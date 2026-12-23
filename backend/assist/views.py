import re
import hashlib
import json

from django.core.cache import cache
from rest_framework import serializers
from rest_framework.throttling import UserRateThrottle
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from lexicon.matching import apply_unambiguous_terms, find_terms

from .llm import LLMUnavailable, generate_summary, model_config
from .summary import summarize

SENSITIVE_PATTERNS = (
    re.compile(r"(?<!\d)\d{6}\s*-\s*[1-8]\d{6}(?!\d)"),
    re.compile(r"(?<!\d)01[016789][ -]?\d{3,4}[ -]?\d{4}(?!\d)"),
    re.compile(r"\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b"),
)


def mask_sensitive(text):
    for pattern in SENSITIVE_PATTERNS:
        text = pattern.sub("[가림]", text)
    return text


class PageModelInput(serializers.Serializer):
    title = serializers.CharField(max_length=200)
    blocks = serializers.ListField(child=serializers.DictField(), max_length=80, allow_empty=False)
    source = serializers.ChoiceField(choices=["current-tab"], required=False)
    content_hash = serializers.CharField(max_length=128, required=False)


def visible_blocks(blocks):
    safe = []
    for block in blocks:
        kind = block.get("type")
        text = block.get("text")
        if kind in {"heading", "paragraph"} and isinstance(text, str):
            safe.append({"type": kind, "text": mask_sensitive(text[:1000])})
        elif kind == "list" and isinstance(block.get("items"), list):
            items = [mask_sensitive(item[:300]) for item in block["items"][:12] if isinstance(item, str)]
            safe.append({"type": kind, "items": items})
    return safe


class AssistThrottle(UserRateThrottle):
    scope = "assist"
    rate = "15/min"


class AssistView(APIView):
    permission_classes = [IsAuthenticated]
    throttle_classes = [AssistThrottle]


class SummaryView(AssistView):
    def post(self, request):
        page = PageModelInput(data=request.data)
        page.is_valid(raise_exception=True)
        payload = dict(page.validated_data)
        payload.pop("content_hash", None)
        payload["title"] = mask_sensitive(payload["title"])
        payload["blocks"] = visible_blocks(payload["blocks"])
        packed = json.dumps(payload, ensure_ascii=False).encode()
        if len(packed) > 64000:
            return Response({"detail": "요약할 내용이 너무 길어요."}, status=400)
        try:
            try:
                config = model_config()
            except LLMUnavailable:
                config = None
            text = "\n".join(block["text"] if "text" in block else "\n".join(block["items"])
                             for block in payload["blocks"]).strip()
            if not text:
                raise ValueError
            cache_input = json.dumps({"model": config[2] if config else None}).encode()
            identifier = hashlib.sha256(packed + cache_input).hexdigest()
            key = f"summary:{request.user.pk}:{identifier}"
            result = cache.get(key)
            if result is not None:
                return Response(result)
            terms = find_terms(text)
            result = None
            if config:
                try:
                    result = generate_summary(config, payload["title"], text[:10000], terms)
                except LLMUnavailable:
                    pass
            method = "gms" if result else "extractive"
            if not result:
                result = summarize(**payload)
                result["sentences"] = [apply_unambiguous_terms(line, terms) for line in result["sentences"]]
        except ValueError:
            return Response({"detail": "읽을 수 있는 본문이 없어요."}, status=400)

        result = {
            "id": identifier,
            "method": method,
            "title": mask_sensitive(result["title"]),
            "sentences": [mask_sensitive(text) for text in result["sentences"]],
        }
        cache.set(key, result, 30 if config and method == "extractive" else 300)
        return Response(result, status=201)


class SummaryDetail(AssistView):
    def get(self, request, key):
        if re.fullmatch("[a-f0-9]{64}", key):
            result = cache.get(f"summary:{request.user.pk}:{key}")
            if result:
                return Response(result)
        return Response({"detail": "요약이 없거나 5분이 지났어요."}, status=404)
