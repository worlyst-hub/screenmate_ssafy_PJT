from datetime import timedelta
from unittest.mock import patch

from django.contrib.auth import get_user_model
from django.core.files.uploadedfile import SimpleUploadedFile
from django.urls import reverse
from django.utils import timezone
from rest_framework.test import APITestCase

from .models import VoiceSession

User = get_user_model()


class VoiceSessionTests(APITestCase):
    def setUp(self):
        self.owner = User.objects.create_user(username="owner")
        self.other = User.objects.create_user(username="other")
        self.client.force_authenticate(self.owner)
        response = self.client.post(reverse("voice-session-create"))
        self.assertEqual(response.status_code, 201, response.data)
        self.session = response.data
        self.pair = reverse("voice-session-pair", args=[self.session["code"]])
        self.inbox = reverse("voice-session-utterances", args=[self.session["id"]])
        self.detail = reverse("voice-session-detail", args=[self.session["id"]])

    @patch.dict("os.environ", {"LLM_MOCK": "False", "GMS_API_KEY": ""})
    def test_missing_key_keeps_phone_dictation_available(self):
        self.client.force_authenticate(None)
        response = self.client.patch(self.pair, {"status": "connected"}, format="json")
        self.assertIs(response.data["whisper"], False)
        sent = self.client.post(self.inbox, {"text": "오늘 날씨"}, format="json",
                                HTTP_X_SCREENMATE_PHONE_TOKEN=response.data["phone_token"])
        self.assertEqual(sent.status_code, 201, sent.data)

    def claim(self):
        self.client.force_authenticate(None)
        response = self.client.patch(self.pair, {"status": "connected"}, format="json")
        self.assertEqual(response.status_code, 200, response.data)
        return {"X-ScreenMate-Phone-Token": response.data["phone_token"]}

    def test_qr_is_unique_and_can_only_be_claimed_once(self):
        self.assertIn(self.session["code"], self.session["pair_url"])
        self.assertTrue(self.session["qr_image"].startswith("data:image/svg+xml;base64,"))
        second = self.client.post(reverse("voice-session-create"))
        self.assertNotEqual(self.session["code"], second.data["code"])
        self.claim()
        self.assertEqual(self.client.patch(self.pair, {"status": "connected"}).status_code, 410)

    @patch("remote.views.recognize_upload", return_value="독거미 헤드셋 다운로드 검색해 주세요")
    def test_phone_audio_is_only_delivered_to_session_owner(self, transcribe):
        phone = self.claim()
        self.assertEqual(self.client.post(self.inbox, {"text": "외부 입력"}).status_code, 403)
        audio = SimpleUploadedFile("speech.wav", b"wave", content_type="audio/wav")
        posted = self.client.post(self.inbox, {"audio": audio}, headers=phone)
        self.assertEqual(posted.status_code, 201, posted.data)
        transcribe.assert_called_once()
        self.client.force_authenticate(self.other)
        self.assertEqual(self.client.get(self.inbox).status_code, 404)
        self.client.force_authenticate(self.owner)
        result = self.client.get(self.inbox)
        self.assertEqual(result.data["items"][0]["text"], posted.data["text"])
        self.assertEqual(self.client.get(self.inbox, {"after": posted.data["id"]}).data["items"], [])
        query = self.client.post(reverse("speech-search-query"), {"text": posted.data["text"]})
        self.assertEqual(query.data["query"], "독거미 헤드셋 다운로드")
        self.assertEqual(self.client.delete(self.detail).status_code, 204)
        self.client.force_authenticate(None)
        self.assertEqual(self.client.post(self.inbox, {"text": "닫힌 뒤 발화"}, headers=phone).status_code, 410)

    def test_close_during_transcription_discards_late_command(self):
        phone = self.claim()

        def close_while_processing(upload):
            VoiceSession.objects.filter(pk=self.session["id"]).update(
                status=VoiceSession.Status.CLOSED, phone_token_hash="")
            return "7번 클릭해 줘"

        audio = SimpleUploadedFile("speech.wav", b"wave", content_type="audio/wav")
        with patch("remote.views.recognize_upload", side_effect=close_while_processing):
            result = self.client.post(self.inbox, {"audio": audio}, headers=phone)
        self.assertEqual(result.status_code, 410)
        self.assertFalse(VoiceSession.objects.get(pk=self.session["id"]).utterances.exists())

    def test_expired_qr_cannot_be_claimed(self):
        VoiceSession.objects.filter(pk=self.session["id"]).update(expires_at=timezone.now() - timedelta(seconds=1))
        self.client.force_authenticate(None)
        self.assertEqual(self.client.patch(self.pair, {"status": "connected"}).status_code, 410)

    def test_private_phone_history(self):
        headers = self.claim()
        sent = self.client.post(self.inbox, {"text": "쉬운 말"}, headers=headers)
        self.assertEqual(sent.status_code, 201)
        path = "/api/users/me/phone-history/"
        self.client.force_authenticate(self.other)
        self.assertEqual(self.client.get(path).data, [])
        self.client.delete(path)
        self.client.force_authenticate(self.owner)
        self.assertEqual(self.client.get(path).data[0]["text"], "쉬운 말")
        self.assertEqual(self.client.delete(path).status_code, 204)
        self.assertEqual(self.client.get(path).data, [])

    def test_tunnel_only_accepts_pair_and_send(self):
        with self.settings(ROOT_URLCONF="config.phone_urls"):
            headers = self.claim()
            self.assertEqual(self.client.post(self.inbox, {"text": "확인"}, headers=headers).status_code, 201)
            self.assertNotEqual(self.client.get(self.inbox).status_code, 200)
            for path in ("/admin/", "/api/auth/login/", "/api/answers/", "/api/voice-sessions/"):
                self.assertEqual(self.client.get(path).status_code, 404)
