from django.test import TestCase
from django.urls import reverse
from rest_framework.authtoken.models import Token
from rest_framework.test import APIClient

from .models import User, UserSetting


class AccountApiTests(TestCase):
    def setUp(self):
        self.client = APIClient()

    def test_registration_login_and_settings(self):
        response = self.client.post(
            "/api/auth/registration/",
            {"username": "tester", "password1": "StrongPass123!", "password2": "StrongPass123!"},
        )
        self.assertEqual(response.status_code, 201)
        user = User.objects.get(username="tester")
        self.assertTrue(UserSetting.objects.filter(user=user).exists())

        response = self.client.post(
            "/api/auth/login/", {"username": "tester", "password": "StrongPass123!"}
        )
        self.assertEqual(response.status_code, 200)
        token = response.data["key"]
        self.assertEqual(Token.objects.get(user=user).key, token)

        self.assertEqual(self.client.get("/api/users/me/settings/").status_code, 401)
        self.client.credentials(HTTP_AUTHORIZATION=f"Token {token}")
        self.assertEqual(self.client.get("/api/users/me/settings/").status_code, 200)
        settings = self.client.get("/api/users/me/settings/").data
        settings["font_scale"] = 1.5
        response = self.client.put("/api/users/me/settings/", settings, format="json")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data["font_scale"], 1.5)
        user.setting.refresh_from_db()
        self.assertEqual(user.setting.font_scale, 1.5)

    def test_health(self):
        response = self.client.get("/api/health/")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json(), {"status": "ok"})


class MenuSettingsTests(TestCase):
    def test_menu_round_trip(self):
        client = APIClient()
        client.force_authenticate(User.objects.create_user(username="reader"))
        url = "/api/users/me/settings/"
        values = dict(menu_side="left", menu_open=True, phone_enabled=True,
                      auto_read=True, tts_rate=1.4, menu_buttons=["voice", "phone", "font"])
        self.assertEqual(client.put(url, values, format="json").status_code, 200)
        for invalid in ({"menu_side": "up"}, {"menu_buttons": ["voice", "voice"]},
                        {"menu_buttons": ["unknown"]}, {"menu_buttons": "voice"}, {"tts_rate": 4}):
            self.assertEqual(client.put(url, invalid, format="json").status_code, 400)
        saved = client.get(url).data
        self.assertEqual({key: saved[key] for key in values}, values)
