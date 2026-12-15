import secrets

from django.conf import settings
from django.db import models


def new_pair_code():
    return "p" + secrets.token_urlsafe(23)


class VoiceSession(models.Model):
    class Status(models.TextChoices):
        WAITING = "waiting"
        CONNECTED = "connected"
        CLOSED = "closed"

    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE)
    code = models.CharField(max_length=32, unique=True, default=new_pair_code)
    status = models.CharField(max_length=12, choices=Status.choices, default=Status.WAITING)
    expires_at = models.DateTimeField()
    last_active_at = models.DateTimeField()
    phone_token_hash = models.CharField(max_length=64, blank=True)


class Utterance(models.Model):
    session = models.ForeignKey(VoiceSession, on_delete=models.CASCADE, related_name="utterances")
    text = models.CharField(max_length=300)
    created_at = models.DateTimeField(auto_now_add=True)
