from unittest.mock import call, patch

from django.contrib.auth import get_user_model
from django.urls import reverse
from rest_framework.test import APITestCase


class AnswerTests(APITestCase):
    def setUp(self):
        self.client.force_authenticate(get_user_model().objects.create_user(username="reader"))
        self.url = reverse("answer-create")

    @patch("assist.answers.model_config", return_value=None)
    def test_missing_model_returns_configuration_error(self, _config):
        self.assertEqual(self.client.post(self.url, {"text": "글자를 크게 보려면?"}).status_code, 503)

    @patch("assist.answers.model_config", return_value=("endpoint", "key", "model"))
    @patch("assist.answers.request_json", side_effect=[
        {"answer": "크롬에서 Ctrl 키와 + 키를 함께 누르세요."},
        {"answer": "어떤 휴대폰을 사용하시나요?"},
    ])
    def test_free_text_reaches_model_and_model_answer_is_returned(self, ask, config):
        from .answers import PROMPT

        first = self.client.post(self.url, {"text": "크롬에서 글자를 크게 보려면?"})
        second = self.client.post(self.url, {"text": "휴대폰에서 설정을 어디서 찾아?"})

        self.assertEqual(first.data["answer"], "크롬에서 Ctrl 키와 + 키를 함께 누르세요.")
        self.assertEqual(second.data["answer"], "어떤 휴대폰을 사용하시나요?")
        self.assertEqual(ask.call_args_list, [
            call(config.return_value, PROMPT, {"question": "크롬에서 글자를 크게 보려면?"}),
            call(config.return_value, PROMPT, {"question": "휴대폰에서 설정을 어디서 찾아?"}),
        ])


    @patch("assist.neural.synthesize_azure", return_value=b"ID3test")
    @patch("assist.neural.speech_config", return_value=("key", "region", "resource"))
    def test_answer_text_can_be_read_with_azure(self, _config, synthesize):
        text = "시작 메뉴에서 설정을 여세요."
        response = self.client.post(reverse("summary-speech"), {"text": text})
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response["Content-Type"], "audio/mpeg")
        self.assertEqual(response["X-ScreenMate-Voice-Provider"], "azure")
        self.assertEqual(synthesize.call_args.args[0], text)
