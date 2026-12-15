import re

from rest_framework import serializers
from rest_framework.response import Response
from rest_framework.views import APIView

from .llm import LLMUnavailable, model_config, request_json
from .views import mask_sensitive, summary_permissions

SUFFIX = re.compile(r"\s*(?:(?:검색|찾기)\s*해|찾아)\s*(?:줘(?:요)?|주세요)$")


class QueryInput(serializers.Serializer):
    text = serializers.CharField(max_length=300)


class SearchQueryView(APIView):
    def get_permissions(self):
        return summary_permissions()

    def post(self, request):
        payload = QueryInput(data=request.data)
        payload.is_valid(raise_exception=True)
        text = mask_sensitive(payload.validated_data["text"]).strip().rstrip(".!?。")
        query = SUFFIX.sub("", text).strip()
        if query == text:
            try:
                config = model_config()
                if config:
                    result = request_json(config,
                        '사용자의 말에서 실제 웹 검색어를 최대 200자로 정리하세요. 제품명과 조건을 보존하고 추측하지 마세요. JSON 객체 {"query":"검색어"}만 반환하세요.',
                        {"text": text})
                    proposed = result.get("query")
                    if isinstance(proposed, str) and 0 < len(proposed.strip()) <= 200:
                        query = mask_sensitive(proposed.strip())
            except LLMUnavailable:
                pass
        if not query:
            return Response({"detail": "검색할 내용을 다시 말해 주세요."}, status=422)
        return Response({"query": query[:200]})
