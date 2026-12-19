from django.conf import settings
from django.db import models
from django.utils import timezone


class ActionLog(models.Model):
    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE)
    domain = models.CharField(max_length=255)
    url_pattern = models.CharField(max_length=255)
    action_label = models.CharField(max_length=100)
    function_type = models.CharField(max_length=30)
    topic = models.CharField(max_length=30, blank=True, default="")
    was_recommended = models.BooleanField(default=False)
    clicked_at = models.DateTimeField(default=timezone.now)

    class Meta:
        indexes = [
            models.Index(fields=["domain", "url_pattern"], name="recommend_page_idx"),
            models.Index(fields=["user", "clicked_at"], name="recommend_user_time_idx"),
        ]


class UserInterest(models.Model):
    user = models.OneToOneField(settings.AUTH_USER_MODEL, on_delete=models.CASCADE)
    mode = models.CharField(max_length=6, choices=[("manual", "직접 고르기"), ("auto", "자동으로 맞추기")], default="manual")
    topics = models.JSONField(default=list)
    pinned = models.JSONField(default=list)
    reason = models.CharField(max_length=300, blank=True, default="")
    previous_topics = models.JSONField(default=list)
    updated_at = models.DateTimeField(auto_now=True)
    auto_checked_at = models.DateTimeField(null=True, blank=True)
