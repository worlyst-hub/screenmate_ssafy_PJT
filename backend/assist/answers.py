from rest_framework import serializers
from rest_framework.response import Response
from rest_framework.views import APIView

from .llm import LLMUnavailable, model_config, request_json
from .views import mask_sensitive, summary_permissions


PROMPT = (
    "ScreenMate의 한국어 답변 도우미입니다. 사용자가 자유롭게 입력한 질문에 답하세요. "
    "쉬운 단어와 짧은 문장을 쓰고, 여러 단계가 필요하면 순서대로 알려 주세요. "
    "중요한 정보가 빠져 있으면 짐작하지 말고 확인 질문을 하세요. "
    "확인하지 않은 최신 정보나 링크는 만들어 내지 마세요. "
    'JSON 객체 {"answer":"답변"}만 반환하세요.'
)


class AnswerInput(serializers.Serializer):
    text = serializers.CharField(max_length=1000)


class AnswerView(APIView):
    def get_permissions(self):
        return summary_permissions()

    def post(self, request):
        payload = AnswerInput(data=request.data)
        payload.is_valid(raise_exception=True)
        try:
            config = model_config()
            if config is None:
                raise LLMUnavailable
        except LLMUnavailable:
            return Response({"detail": "AI 답변을 쓰려면 서버의 GMS 모델을 설정해 주세요."}, status=503)

        try:
            question = mask_sensitive(payload.validated_data["text"])
            answer = request_json(config, PROMPT, {"question": question}).get("answer")
            if not isinstance(answer, str) or not 0 < len(answer.strip()) <= 1000:
                raise LLMUnavailable
        except LLMUnavailable:
            return Response({"detail": "AI 답변을 받지 못했어요. 다시 시도해 주세요."}, status=502)

        return Response({"answer": mask_sensitive(answer.strip())})
