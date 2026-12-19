from django.conf import settings
from django.db import models


class Post(models.Model):
    class Category(models.TextChoices):
        SHARE = "share", "설정 나눔"
        HELP = "help", "사이트 이용 도움"

    class Target(models.TextChoices):
        LOW_VISION = "low_vision", "저시력"
        TREMOR = "tremor", "손 떨림"
        BEGINNER = "beginner", "처음 쓰는 분"
        HEARING = "hearing", "소리 위주"
        ETC = "etc", "기타"

    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE)
    category = models.CharField(max_length=10, choices=Category.choices, default=Category.SHARE)
    target = models.CharField(max_length=20, choices=Target.choices)
    title = models.CharField(max_length=100)
    content = models.TextField()
    setting_snapshot = models.JSONField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-created_at", "-pk"]


class Comment(models.Model):
    post = models.ForeignKey(Post, on_delete=models.CASCADE, related_name="comments")
    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE)
    content = models.CharField(max_length=1000)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["created_at", "pk"]


class PostLike(models.Model):
    post = models.ForeignKey(Post, on_delete=models.CASCADE, related_name="likes")
    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        constraints = [models.UniqueConstraint(fields=["post", "user"], name="unique_post_like")]
