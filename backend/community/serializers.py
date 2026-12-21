from rest_framework import serializers

from accounts.serializers import UserSettingSerializer
from .models import Comment, Post


class AuthorSerializerMixin:
    def get_author(self, obj):
        return obj.user.nickname or obj.user.username

    def get_is_mine(self, obj):
        return self.context["request"].user.pk == obj.user_id

    def get_can_delete(self, obj):
        user = self.context["request"].user
        return user.is_authenticated and (self.get_is_mine(obj) or user.is_staff)


class PostSerializer(AuthorSerializerMixin, serializers.ModelSerializer):
    author = serializers.SerializerMethodField()
    is_mine = serializers.SerializerMethodField()
    can_delete = serializers.SerializerMethodField()
    category_label = serializers.CharField(source="get_category_display", read_only=True)
    target_label = serializers.CharField(source="get_target_display", read_only=True)
    like_count = serializers.IntegerField(read_only=True)
    comment_count = serializers.IntegerField(read_only=True)
    liked = serializers.BooleanField(read_only=True)
    refresh_snapshot = serializers.BooleanField(write_only=True, required=False, default=False)
    title = serializers.CharField(max_length=100, error_messages={
        "blank": "제목을 입력해 주세요.", "required": "제목을 입력해 주세요.",
    })
    content = serializers.CharField(error_messages={
        "blank": "내용을 입력해 주세요.", "required": "내용을 입력해 주세요.",
    })

    class Meta:
        model = Post
        fields = ["id", "category", "category_label", "target", "target_label", "title",
                  "content", "setting_snapshot", "author", "like_count", "comment_count",
                  "liked", "is_mine", "can_delete", "created_at", "updated_at", "refresh_snapshot"]
        read_only_fields = ["setting_snapshot", "created_at", "updated_at"]

    def snapshot(self):
        return dict(UserSettingSerializer(self.context["request"].user.setting).data)

    def create(self, validated_data):
        validated_data.pop("refresh_snapshot", None)
        validated_data["setting_snapshot"] = (
            self.snapshot() if validated_data.get("category", "share") == "share" else None
        )
        return super().create(validated_data)

    def update(self, instance, validated_data):
        refresh = validated_data.pop("refresh_snapshot", False)
        category = validated_data.get("category", instance.category)
        if category == "help":
            validated_data["setting_snapshot"] = None
        elif refresh or instance.category != "share":
            validated_data["setting_snapshot"] = self.snapshot()
        return super().update(instance, validated_data)


class CommentSerializer(AuthorSerializerMixin, serializers.ModelSerializer):
    author = serializers.SerializerMethodField()
    is_mine = serializers.SerializerMethodField()
    can_delete = serializers.SerializerMethodField()
    content = serializers.CharField(max_length=1000, error_messages={
        "blank": "댓글을 입력해 주세요.", "required": "댓글을 입력해 주세요.",
    })

    class Meta:
        model = Comment
        fields = ["id", "content", "author", "is_mine", "can_delete", "created_at"]
        read_only_fields = ["created_at"]
