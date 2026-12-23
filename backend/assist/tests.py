import json
from unittest.mock import call, patch

from django.contrib.auth import get_user_model
from django.core.cache import cache
from django.urls import reverse
from rest_framework.test import APITestCase


class AnswerTests(APITestCase):
    def setUp(self):
        cache.clear()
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

    @patch("assist.answers.model_config", return_value=("endpoint", "key", "model"))
    @patch("assist.answers.request_json", return_value={"answer": "페이지 안내입니다."})
    def test_page_is_masked_and_only_visible_content_reaches_model(self, ask, _config):
        page = {"title": "연락처 010-1234-5678", "url": "https://private.test",
                "inputs": [{"value": "비밀 입력"}], "blocks": [
                    {"type": "heading", "text": "신청 안내", "level": 1},
                    {"type": "paragraph", "text": "주민번호 900101-1234567"},
                    {"type": "list", "items": ["전화 010-9999-8888", "오늘 마감"]},
                    {"type": "input", "text": "비밀 입력"}]}
        result = self.client.post(self.url, {"text": "이 사이트는 뭐야?", "page": page}, format="json")
        self.assertEqual(result.status_code, 200)
        data = ask.call_args.args[2]
        self.assertEqual(data["page"], {"title": "연락처 [가림]", "blocks": [
            {"type": "heading", "text": "신청 안내"},
            {"type": "paragraph", "text": "주민번호 [가림]"},
            {"type": "list", "items": ["전화 [가림]", "오늘 마감"]}]})
        self.assertEqual(data["question"], "이 사이트는 뭐야?")

    @patch("assist.answers.model_config", return_value=("endpoint", "key", "model"))
    @patch("assist.answers.request_json", return_value={"answer": "안내입니다."})
    def test_large_page_drops_trailing_blocks_within_byte_limit(self, ask, _config):
        blocks = [{"type": "paragraph", "text": str(i) + "가" * 990} for i in range(100)]
        result = self.client.post(self.url, {"text": "여기 설명해 줘", "page": {
            "title": "안내", "blocks": blocks}}, format="json")
        self.assertEqual(result.status_code, 200)
        page = ask.call_args.args[2]["page"]
        self.assertLessEqual(len(json.dumps(page, ensure_ascii=False).encode()), 64000)
        self.assertGreater(len(page["blocks"]), 0)
        self.assertLess(len(page["blocks"]), 80)
        self.assertEqual(page["blocks"], blocks[:len(page["blocks"])])

    @patch("assist.answers.model_config", return_value=("endpoint", "key", "model"))
    @patch("assist.answers.request_json", return_value={"answer": "일반 안내입니다."})
    def test_unusable_page_falls_back_to_question_only(self, ask, _config):
        for page in [None, {}, {"title": "안내", "blocks": []},
                     {"title": "안내", "blocks": [{"type": "input", "text": "비밀"}]},
                     {"title": "안내", "blocks": [{"type": "paragraph", "text": "  "}]}]:
            with self.subTest(page=page):
                result = self.client.post(self.url, {"text": "질문", "page": page}, format="json")
                self.assertEqual(result.status_code, 200)
                self.assertEqual(ask.call_args.args[2], {"question": "질문"})
