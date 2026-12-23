import io
import wave
from unittest.mock import patch

from django.contrib.auth import get_user_model
from django.core.cache import cache
from django.core.files.uploadedfile import SimpleUploadedFile
from rest_framework.test import APITestCase


def sol_reply(text):
    # 추론 항목이 먼저 와도 답변 글만 읽는지 함께 확인한다.
    return {"output": [{"type": "reasoning", "summary": []},
                       {"type": "message", "content": [{"type": "output_text", "text": text}]}]}


@patch.dict("os.environ", GMS_API_KEY="test-key", GMS_BASE_URL="https://gms.example/v1/",
            GMS_MODEL="gpt-6-sol", GMS_STT_MODEL="whisper-1", LLM_MOCK="False")
@patch("requests.post")
class GMSIntegrationTests(APITestCase):
    def setUp(self):
        cache.clear()
        self.addCleanup(cache.clear)
        self.client.force_authenticate(get_user_model().objects.create_user("reader"))

    def transcribe(self):
        buf = io.BytesIO()
        with wave.open(buf, "wb") as wav:
            wav.setparams((1, 2, 16000, 0, "NONE", ""))
            wav.writeframes(bytes(6400))
        audio = SimpleUploadedFile("test.wav", buf.getvalue(), "audio/wav")
        return self.client.post("/api/transcriptions/", {"audio": audio}, format="multipart")

    def test_whisper_then_sol(self, post):
        post.return_value.status_code = 200
        post.return_value.json.return_value = {"text": "글자를 어떻게 키워요?"}
        result = self.transcribe()
        self.assertEqual(result.data, {"transcript": "글자를 어떻게 키워요?"})
        self.assertEqual(post.call_args.args[0], "https://gms.example/v1/audio/transcriptions")
        options = post.call_args.kwargs
        self.assertEqual(options["headers"]["Authorization"], "Bearer test-key")
        self.assertEqual(options["data"]["model"], "whisper-1")
        self.assertEqual(options["data"]["language"], "ko")
        self.assertTrue(options["files"]["file"][1].startswith(b"RIFF"))
        post.return_value.json.return_value = sol_reply('{"answer":"가+를 눌러요."}')
        answer = self.client.post("/api/answers/", {"text": result.data["transcript"]})
        self.assertEqual(answer.data["answer"], "가+를 눌러요.")
        self.assertEqual(post.call_args.args[0], "https://gms.example/v1/responses")
        self.assertEqual(post.call_args.kwargs["json"]["model"], "gpt-6-sol")
        self.assertEqual(post.call_args.kwargs["json"]["reasoning"], {"effort": "none"})
        self.assertEqual(post.call_args.kwargs["json"]["text"], {"format": {"type": "json_object"}})
        self.assertIs(post.call_args.kwargs["json"]["store"], False)

    def test_previous_model_still_uses_chat_completions(self, post):
        post.return_value.json.return_value = {"choices": [{"message": {"content": '{"answer":"안녕하세요."}'}}]}
        with patch.dict("os.environ", GMS_MODEL="gpt-5.4-mini"):
            result = self.client.post("/api/answers/", {"text": "안녕"})
        self.assertEqual(result.data["answer"], "안녕하세요.")
        self.assertEqual(post.call_args.args[0], "https://gms.example/v1/chat/completions")
        self.assertEqual(post.call_args.kwargs["json"]["messages"][0]["role"], "developer")

    def test_unreadable_sol_reply_is_reported(self, post):
        for body in [{}, {"output": []}, {"output": [None]}, sol_reply("JSON 아님")]:
            with self.subTest(body=body):
                post.return_value.json.return_value = body
                self.assertEqual(self.client.post("/api/answers/", {"text": "안녕"}).status_code, 502)

    def test_no_credit_used_when_disabled_or_invalid(self, post):
        with patch.dict("os.environ", LLM_MOCK="True"):
            self.assertEqual(self.transcribe().status_code, 503)
        with patch.dict("os.environ", GMS_API_KEY=""):
            self.assertEqual(self.transcribe().status_code, 503)
        bad = SimpleUploadedFile("broken.wav", b"broken")
        self.assertEqual(self.client.post("/api/transcriptions/", {"audio": bad}).status_code, 400)
        post.assert_not_called()

    def test_upstream_errors(self, post):
        for code, expected in [(401, 503), (429, 429), (500, 502)]:
            post.return_value.status_code = code
            self.assertEqual(self.transcribe().status_code, expected)
        post.return_value.status_code = 200
        post.return_value.json.return_value = {"text": " "}
        self.assertEqual(self.transcribe().status_code, 422)

    def test_rewrite_numbers_and_masking(self, post):
        post.return_value.json.return_value = sol_reply('{"text":"10일까지 신청하세요."}')
        path = "/api/rewrites/"
        result = self.client.post(path, {"text": "10일까지 신청. 010-1234-5678"})
        self.assertEqual(result.status_code, 200)
        self.assertNotIn("010-1234-5678", str(post.call_args))
        self.assertEqual(self.client.post(path, {"text": "12일까지 신청"}).status_code, 422)

    def test_no_search_key(self, post):
        with patch.dict("os.environ", NAVER_CLIENT_ID="", NAVER_CLIENT_SECRET=""):
            response = self.client.get("/api/search/", {"query": "C++ & AI"})
        self.assertEqual(response.data["provider"], "link")
        self.assertEqual(response.data["items"][0]["url"], "https://search.daum.net/search?q=C%2B%2B+%26+AI")
        post.assert_not_called()

    def test_guest_cannot_spend_credits(self, post):
        self.client.force_authenticate(None)
        with self.settings(DEBUG=True):
            for path in ("rewrites", "answers", "transcriptions", "summaries"):
                self.assertIn(self.client.post(f"/api/{path}/").status_code, [401, 403])
        post.assert_not_called()

    def test_user_throttle(self, post):
        with patch.dict("os.environ", LLM_MOCK="True"):
            for _ in range(15):
                self.assertEqual(self.client.post("/api/answers/", {"text": "안녕"}).status_code, 503)
            self.assertEqual(self.client.post("/api/answers/", {"text": "안녕"}).status_code, 429)
        post.assert_not_called()

    def test_auto_model_and_summary_fallback(self, post):
        from .llm import model_config
        payload = {"title": "신청 안내", "source": "current-tab", "blocks": [
            {"type": "paragraph", "text": "이번 신청은 금요일까지 가능합니다. 이번 신청은 금요일까지 가능합니다! 준비 서류를 확인하세요."}]}
        with patch.dict("os.environ", LLM_MOCK="auto"):
            self.assertEqual(model_config()[2], "gpt-6-sol")
            with patch.dict("os.environ", GMS_API_KEY=""):
                self.assertIsNone(model_config())
                response = self.client.post("/api/summaries/", payload, format="json")
                self.assertEqual(response.data["method"], "extractive")
                self.assertEqual(len(response.data["sentences"]), 2)
                post.assert_not_called()
            post.return_value.json.return_value = sol_reply('{"sentences":["금요일까지 서류를 확인해 신청하세요."]}')
            result = self.client.post("/api/summaries/", payload, format="json")
            self.assertEqual(result.data["method"], "gms")
