import re

from rest_framework import serializers
from rest_framework.response import Response
from rest_framework.views import APIView

from .llm import LLMUnavailable, model_config, request_json
from .models import VoiceCommand
from .views import AssistView, mask_sensitive

ACTIONS = ("SEARCH", "OPEN", "BACK", "ZOOM", "SCROLL", "MODE", "READ", "SUMMARIZE", "HELP")
# Only these reversible suggestions may come from a model. Never generate click targets.
SUGGESTIONS = {
    "크게": {"action": "ZOOM", "direction": "in"},
    "작게": {"action": "ZOOM", "direction": "out"},
    "위로": {"action": "SCROLL", "direction": "up"},
    "아래로": {"action": "SCROLL", "direction": "down"},
    "뒤로": {"action": "BACK"},
    "요약": {"action": "SUMMARIZE"},
}
UNKNOWN = {"action": "UNKNOWN", "reply": "명령을 이해하지 못했어요. ‘아래로’처럼 말해 보세요."}


class Intent(serializers.Serializer):
    text = serializers.CharField(max_length=300)
    inputs = serializers.ListField(child=serializers.DictField(), required=False, max_length=50)


def interpret(data):
    text = data["text"].rstrip(".! ")
    compact = re.sub(r"\s+", "", text)
    match = re.fullmatch(
        r"([1-9]\d?|[일이삼사오육칠팔구]?십[일이삼사오육칠팔구]?|[일이삼사오육칠팔구])번(?:째)?"
        r"(?:버튼|카드|링크)?(?:을|를)?(?:좀)?(?:(?:열어|눌러|터치해?|클릭해?|선택해?)(?:줘|주세요|줄래|줄래요|봐)?)?", compact
    )
    if match:
        number = match[1]
        if not number.isdigit():
            digits = "영일이삼사오육칠팔구"
            ten, sep, unit = number.partition("십")
            number = str((digits.index(ten or "일") * 10 + digits.index(unit)) if sep else digits.index(ten))
        return {"action": "OPEN", "target": number}
    search = re.fullmatch(r"(.+?)\s*검색\s*해\s*줘", text)
    if search:
        for field in data.get("inputs", []):
            if (field.get("kind") == "search" and field.get("sensitive") is False
                    and re.fullmatch(r"i\d+", str(field.get("id", "")))):
                return {"action": "SEARCH", "input": field["id"], "query": search[1].strip()}
        return UNKNOWN
    for pattern, label in [(r"뒤로(가줘|가)?", "뒤로"), (r"요약(해줘|듣기)?", "요약"),
                           (r"(글자|글씨)(를)?(크게|키워줘)", "크게"), (r"(글자|글씨)(를)?(작게|줄여줘)", "작게"),
                           (r"내려줘", "아래로"), (r"올려줘", "위로")]:
        if re.fullmatch(pattern, compact):
            return SUGGESTIONS[label]
    if compact in SUGGESTIONS:
        return SUGGESTIONS[compact]
    config = model_config()
    if not config:
        return UNKNOWN
    result = request_json(config, '명시적 화면 조작만 분류하세요. {"intent":"크게|작게|위로|아래로|뒤로|요약|모름"} 중 하나를 JSON으로 답하세요.',
                          {"text": mask_sensitive(text)})
    return SUGGESTIONS.get(str(result.get("intent")), UNKNOWN)


class CommandView(AssistView):
    def post(self, request):
        payload = Intent(data=request.data)
        payload.is_valid(raise_exception=True)
        try:
            command = interpret(payload.validated_data)
        except LLMUnavailable:
            return Response({"detail": "AI 명령 해석을 사용할 수 없어요."}, status=503)
        if command != UNKNOWN:
            VoiceCommand.objects.create(user=request.user, action=command["action"])
        return Response(command, status=201)


class ActionInput(serializers.Serializer):
    action = serializers.ChoiceField(choices=ACTIONS)


class CommandHistory(APIView):
    def get(self, request):
        return Response(list(VoiceCommand.objects.filter(user=request.user).values("id", "action", "created_at")[:20]))

    def post(self, request):
        payload = ActionInput(data=request.data)
        payload.is_valid(raise_exception=True)
        VoiceCommand.objects.create(user=request.user, **payload.validated_data)
        return Response(status=201)

    def delete(self, request):
        VoiceCommand.objects.filter(user=request.user).delete()
        return Response(status=204)
