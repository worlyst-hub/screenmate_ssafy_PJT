from django.conf import settings
from django.db import models


class VoiceCommand(models.Model):
    """Store the action type only, never the recording, query, URL or page content."""
    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE)
    action = models.CharField(max_length=16)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-id"]
