from django.contrib.auth import get_user_model
from rest_framework.test import APITestCase

from .models import EasyTerm


class SimplifyTests(APITestCase):
    fixtures = ["easy_terms"]

    def test_login_required(self):
        self.assertIn(self.client.post("/api/simplify/", {"text": "가드닝"}).status_code, (401, 403))

    def test_explain_once(self):
        self.client.force_authenticate(get_user_model().objects.create_user("reader"))
        response = self.client.post("/api/simplify/", {"text": "가드닝을 배워요. 가드닝과 가드너는 달라요."})
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data["text"], "가드닝(생활 원예)을 배워요. 가드닝과 가드너(정원사, 원예사)는 달라요.")
        self.assertEqual(len(response.data["matches"]), 2)

    def test_boundaries_and_validation(self):
        self.client.force_authenticate(get_user_model().objects.create_user("reader"))
        for text in (" ", "가" * 5001):
            self.assertEqual(self.client.post("/api/simplify/", {"text": text}).status_code, 400)
        text = "가드닝센터 12월 21일"
        self.assertEqual(self.client.post("/api/simplify/", {"text": text}).data["text"], text)
        EasyTerm.objects.all().delete()
        self.assertEqual(self.client.post("/api/simplify/", {"text": text}).status_code, 503)
