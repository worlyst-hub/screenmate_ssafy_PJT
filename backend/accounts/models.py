from django.contrib.auth.models import AbstractUser
from django.db import models


class User(AbstractUser):
    nickname = models.CharField(max_length=50, blank=True)


class UserSetting(models.Model):
    user = models.OneToOneField(User, on_delete=models.CASCADE, related_name="setting")
    font_scale = models.FloatField(default=1.0)
    high_contrast = models.BooleanField(default=False)
    tts_rate = models.FloatField(default=1.0)
    auto_read = models.BooleanField(default=False)
    default_mode = models.CharField(max_length=20, default="easy")
    menu_side = models.CharField(max_length=10, default="right")
    menu_open = models.BooleanField(default=False)
    menu_buttons = models.JSONField(default=list)
    phone_enabled = models.BooleanField(default=False)
