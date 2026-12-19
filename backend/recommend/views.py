from datetime import datetime, time, timedelta

from django.contrib.auth import get_user_model
from django.db import transaction
from django.db.models import Count, Q
from django.utils import timezone
from rest_framework import serializers, status
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView

from .classify import classify
from .interests import TOPIC_LABELS, refresh_interests
from .models import ActionLog, UserInterest
from .scoring import recommend_actions
from .serializers import (
    ActionLogInputSerializer, ActionLogSerializer, InterestInputSerializer,
    InterestSerializer, RecommendationSerializer,
)


class ActionLogView(APIView):
    def post(self, request):
        serializer = ActionLogInputSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data
        domain, pattern = data.pop("url")
        now = timezone.now()
        with transaction.atomic():
            # 같은 사용자의 짧은 중복 요청은 하나의 기록으로 처리한다.
            get_user_model().objects.select_for_update().get(pk=request.user.pk)
            log = ActionLog.objects.filter(
                user=request.user, domain=domain, url_pattern=pattern,
                action_label=data["action_label"], clicked_at__gte=now - timedelta(seconds=2), clicked_at__lte=now,
            ).order_by("-clicked_at").first()
            if log is None:
                log = ActionLog.objects.create(
                    user=request.user, domain=domain, url_pattern=pattern,
                    function_type=classify(data["action_label"]), clicked_at=now, **data,
                )
        return Response(ActionLogSerializer(log).data, status=status.HTTP_201_CREATED)


class FunctionRecommendationView(APIView):
    permission_classes = [AllowAny]

    def post(self, request):
        serializer = RecommendationSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data
        return Response(recommend_actions(*data["url"], data["actions"], request.user))


class MyActionLogsView(APIView):
    def get(self, request):
        period = request.query_params.get("period", "all")
        if period not in {"today", "week", "all"}:
            raise serializers.ValidationError({"period": "today, week, all 중 하나를 골라 주세요."})
        now = timezone.now()
        logs = ActionLog.objects.filter(user=request.user, clicked_at__lte=now)
        if period != "all":
            date = timezone.localdate(now)
            if period == "week":
                date -= timedelta(days=date.weekday())
            start = timezone.make_aware(datetime.combine(date, time.min))
            logs = logs.filter(clicked_at__gte=start)
        totals = logs.aggregate(total=Count("id"), recommended=Count("id", filter=Q(was_recommended=True)))
        sites = {}
        for row in logs.values("domain", "action_label").annotate(count=Count("id")).order_by("domain", "-count", "action_label"):
            actions = sites.setdefault(row["domain"], [])
            if len(actions) < 5:
                actions.append({"label": row["action_label"], "count": row["count"]})
        topics = [
            {**row, "label": TOPIC_LABELS[row["topic"]]}
            for row in logs.filter(topic__in=TOPIC_LABELS).values("topic").annotate(count=Count("id")).order_by("-count", "topic")
        ]
        return Response({
            "period": period, **totals,
            "recommended_ratio": totals["recommended"] / totals["total"] if totals["total"] else 0,
            "sites": [{"domain": domain, "actions": actions} for domain, actions in sites.items()],
            "topics": topics,
            "recent": ActionLogSerializer(logs.order_by("-clicked_at", "-id")[:20], many=True).data,
        })


class MyInterestsView(APIView):
    def get(self, request):
        interest, _ = UserInterest.objects.get_or_create(user=request.user)
        return Response(InterestSerializer(refresh_interests(interest)).data)

    def put(self, request):
        interest, _ = UserInterest.objects.get_or_create(user=request.user)
        serializer = InterestInputSerializer(interest, data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data
        old_topics = interest.topics[:]
        for key, value in data.items():
            setattr(interest, key, value)
        interest.topics = list(dict.fromkeys([*interest.topics, *interest.pinned]))
        if interest.topics != old_topics:
            interest.previous_topics = old_topics
            interest.reason = "직접 고른 관심사예요."
        if interest.mode == "auto":
            # 자동 전환 시 되돌릴 대상은 요청 이전에 저장한 관심사다.
            interest.topics = old_topics
            refresh_interests(interest, force=True)
        else:
            interest.save()
        return Response(InterestSerializer(interest).data)
