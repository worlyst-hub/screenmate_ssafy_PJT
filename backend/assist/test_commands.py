from unittest.mock import patch

from django.contrib.auth import get_user_model
from django.core.cache import cache
from rest_framework.test import APITestCase


class CommandTests(APITestCase):
    def setUp(self):
        cache.clear()
        self.alice = get_user_model().objects.create_user(username="alice")
        self.bob = get_user_model().objects.create_user(username="bob")
        self.client.force_authenticate(self.alice)

    def test_numbered_click(self):
        for text in ("7번 눌러줘", "칠 번 클릭해 주세요.", "7번 버튼을 터치해줘"):
            result = self.client.post("/api/voice-commands/", {"text": text})
            self.assertEqual(result.data, {"action": "OPEN", "target": "7"})

    def test_safe_search_and_private_history(self):
        url = "/api/voice-commands/"
        history = "/api/users/me/voice-commands/"
        field = {"id": "i1", "kind": "search", "sensitive": True}
        data = {"text": "기초 연금 검색해 줘", "inputs": [field]}
        self.assertEqual(self.client.post(url, data, format="json").data["action"], "UNKNOWN")
        field["sensitive"] = False
        self.assertEqual(self.client.post(url, data, format="json").data,
                         {"action": "SEARCH", "query": "기초 연금", "input": "i1"})
        self.assertEqual(self.client.post(history, {"action": "BACK"}).status_code, 201)
        rows = self.client.get(history).data
        self.assertEqual([row["action"] for row in rows], ["BACK", "SEARCH"])
        self.assertEqual(set(rows[0]), {"id", "action", "created_at"})
        self.client.force_authenticate(self.bob)
        self.assertEqual(self.client.get(history).data, [])
        self.client.delete(history)
        self.client.force_authenticate(self.alice)
        self.assertEqual(len(self.client.get(history).data), 2)
        self.client.delete(history)
        self.assertEqual(self.client.get(history).data, [])

    @patch("assist.commands.model_config", return_value=("endpoint", "key", "model"))
    @patch("assist.commands.request_json", return_value={"intent": "OPEN", "target": "a1"})
    def test_model_cannot_generate_click(self, *_):
        response = self.client.post("/api/voice-commands/", {"text": "임의의 요청"})
        self.assertEqual(response.data["action"], "UNKNOWN")

    @patch("assist.views.model_config", return_value=None)
    def test_summary_cache_is_private(self, *_):
        payload = {"title": "안내", "blocks": [{"type": "paragraph", "text": "신청 기간은 오늘부터 내일까지입니다."}]}
        response = self.client.post("/api/summaries/", payload, format="json")
        self.assertEqual(response.status_code, 201)
        path = "/api/summaries/" + response.data["id"] + "/"
        self.assertEqual(self.client.get(path).data, response.data)
        self.client.force_authenticate(self.bob)
        self.assertEqual(self.client.get(path).status_code, 404)
