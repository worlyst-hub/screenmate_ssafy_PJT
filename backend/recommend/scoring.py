from datetime import timedelta

from django.db.models import Count
from django.utils import timezone

from .classify import FUNCTION_LABELS, classify
from .models import ActionLog


WEIGHTS = {"content": 0.3, "structure": 0.2, "group": 0.3, "personal": 0.2}
CONTENT_SCORES = {
    "search": 0.85, "lookup": 0.8, "apply": 0.8, "login": 0.6,
    "pay": 0.6, "support": 0.65, "nav": 0.15, "content": 0.25,
}
LONG_LABEL_FACTOR = 0.5


def label_counts(queryset):
    return dict(queryset.order_by().values_list("action_label").annotate(count=Count("id")))


def recommend_actions(domain, url_pattern, actions, user):
    if not actions:
        return []
    now = timezone.now()
    page = ActionLog.objects.filter(domain=domain, url_pattern=url_pattern, clicked_at__lte=now)
    group = page.filter(clicked_at__gte=now - timedelta(days=30))
    personal_counts = {}
    if user.is_authenticated:
        group = group.exclude(user=user)
        personal_counts = label_counts(page.filter(user=user))
    group_counts = label_counts(group)
    group_total = sum(group_counts.values())
    personal_total = sum(personal_counts.values())
    ranked = []
    for action in actions:
        label = action["label"]
        function_type = classify(label)
        structure = max(0, 1 - (action["no"] - 1) / len(actions))
        if len(label) > 25:
            structure *= LONG_LABEL_FACTOR
        group_ratio = group_counts.get(label, 0) / group_total if group_total else 0
        personal_ratio = personal_counts.get(label, 0) / personal_total if personal_total else 0
        signals = {
            "content": CONTENT_SCORES[function_type], "structure": structure,
            "group": group_ratio, "personal": personal_ratio,
        }
        contributions = {key: WEIGHTS[key] * value for key, value in signals.items()}
        # 동일 기여도에서는 실제 이용 이력이 있는 신호를 먼저 설명한다.
        strongest = max(("group", "personal", "content", "structure"), key=contributions.get)
        reasons = {
            "group": f"최근 30일 다른 이용자의 이 페이지 클릭 중 {group_ratio:.0%}예요",
            "personal": "자주 누르신 기능이에요",
            "content": f"{FUNCTION_LABELS[function_type]} 기능이에요",
            "structure": "화면 위쪽의 주요 버튼이에요",
        }
        ranked.append({
            "id": action["id"], "label": label, "score": round(sum(contributions.values()), 6),
            "function_type": function_type, "reason": reasons[strongest],
        })
    return sorted(ranked, key=lambda item: -item["score"])[:5]
