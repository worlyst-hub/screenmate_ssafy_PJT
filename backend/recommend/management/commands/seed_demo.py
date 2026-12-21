from django.contrib.auth import get_user_model
from django.core.management import BaseCommand, call_command, CommandError
from django.db import transaction
from django.db.models import Max
from django.utils import timezone

from community.models import Post, Comment, PostLike
from recommend.models import ActionLog


class Command(BaseCommand):
    help = "빈 DB에만 예시를 넣고 최근 30일 추천에 사용할 수 있도록 클릭 시각을 맞춥니다."

    @transaction.atomic
    def handle(self, *args, **options):
        if any(model.objects.exists() for model in (get_user_model(), Post, Comment, PostLike, ActionLog)):
            raise CommandError("회원 또는 활동 데이터가 있어 예시를 넣지 않았습니다.")
        call_command("loaddata", "community_examples", "recommend_examples")
        offset = timezone.now() - ActionLog.objects.aggregate(last=Max("clicked_at"))["last"]
        rows = list(ActionLog.objects.all())
        for row in rows:
            row.clicked_at += offset
        ActionLog.objects.bulk_update(rows, ["clicked_at"])
