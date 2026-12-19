import re
import unicodedata
from urllib.parse import unquote, urlsplit

from rest_framework import serializers

from .interests import TOPIC_LABELS
from .models import ActionLog, UserInterest


def private_label(value):
    normalized = unicodedata.normalize("NFKC", value)
    return (
        len(re.sub(r"\D", "", normalized)) >= 12
        or re.search(r"(?:비밀\s*번호|password|passwd|pwd|카드\s*번호)\s*[:=]\s*\S+", normalized, re.I)
    )


class SafeLabelField(serializers.CharField):
    def __init__(self, **kwargs):
        super().__init__(max_length=100, **kwargs)

    def to_internal_value(self, data):
        if not isinstance(data, str):
            self.fail("invalid")
        value = super().to_internal_value(data)
        if private_label(value):
            raise serializers.ValidationError("개인정보처럼 보이는 내용은 기록할 수 없어요.")
        return value


def normalize_url(value):
    try:
        parsed = urlsplit(value)
        domain = parsed.hostname
        if parsed.scheme not in {"http", "https"} or not domain or parsed.username is not None or parsed.password is not None:
            raise ValueError
        if parsed.port is not None and not 1 <= parsed.port <= 65535:
            raise ValueError
        domain = domain.rstrip(".").encode("idna").decode("ascii").lower()
        # 퍼센트 인코딩된 숫자나 긴 식별자도 저장하기 전에 가린다.
        path = unquote(parsed.path, errors="strict")
        segments = [
            ":id" if re.search(r"\d|@", segment) or len(segment) >= 24 else segment
            for segment in path.split("/")
        ]
        pattern = "/".join(segments) or "/"
        if len(domain) > 255 or len(pattern) > 255 or any(ord(char) < 32 for char in path):
            raise ValueError
        return domain, pattern
    except (ValueError, UnicodeError):
        raise serializers.ValidationError("올바른 웹 주소를 입력해 주세요.") from None


class PageSerializer(serializers.Serializer):
    url = serializers.URLField(max_length=4096)

    def validate_url(self, value):
        return normalize_url(value)


class ActionLogInputSerializer(PageSerializer):
    action_label = SafeLabelField()
    topic = serializers.ChoiceField(choices=list(TOPIC_LABELS), allow_blank=True, default="")
    was_recommended = serializers.BooleanField(default=False)


class ActionSerializer(serializers.Serializer):
    id = serializers.CharField(max_length=200)
    no = serializers.IntegerField(min_value=1)
    label = SafeLabelField()
    kind = serializers.CharField(max_length=30)


class RecommendationSerializer(PageSerializer):
    actions = ActionSerializer(many=True, max_length=200)

    def validate_actions(self, actions):
        ids = [action["id"] for action in actions]
        if len(ids) != len(set(ids)):
            raise serializers.ValidationError("버튼 id는 서로 달라야 해요.")
        return actions


class ActionLogSerializer(serializers.ModelSerializer):
    class Meta:
        model = ActionLog
        fields = ["id", "domain", "url_pattern", "action_label", "function_type", "topic", "was_recommended", "clicked_at"]


class InterestInputSerializer(serializers.Serializer):
    mode = serializers.ChoiceField(choices=["manual", "auto"], required=False)
    topics = serializers.ListField(child=serializers.ChoiceField(choices=list(TOPIC_LABELS)), max_length=5, required=False)
    pinned = serializers.ListField(child=serializers.ChoiceField(choices=list(TOPIC_LABELS)), max_length=5, required=False)

    def to_internal_value(self, data):
        if isinstance(data, dict) and set(data) - set(self.fields):
            raise serializers.ValidationError({"non_field_errors": ["mode, topics, pinned만 바꿀 수 있어요."]})
        return super().to_internal_value(data)

    def validate(self, attrs):
        for field in ("topics", "pinned"):
            if field in attrs and len(attrs[field]) != len(set(attrs[field])):
                raise serializers.ValidationError({field: "같은 주제를 두 번 고를 수 없어요."})
        topics = attrs.get("topics", self.instance.topics)
        pinned = attrs.get("pinned", self.instance.pinned)
        if len(set(topics) | set(pinned)) > 5:
            raise serializers.ValidationError({"topics": "고정한 주제를 포함해 최대 5개까지 고를 수 있어요."})
        return attrs


class InterestSerializer(serializers.ModelSerializer):
    choices = serializers.SerializerMethodField()

    class Meta:
        model = UserInterest
        fields = ["mode", "topics", "pinned", "reason", "previous_topics", "choices"]

    def get_choices(self, obj):
        return [{"value": value, "label": label} for value, label in TOPIC_LABELS.items()]
