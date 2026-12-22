import os
from datetime import datetime, timedelta, timezone as dt_timezone
from unittest.mock import patch

from django.contrib.auth import get_user_model
from django.contrib.auth.models import AnonymousUser
from django.test import SimpleTestCase
from django.utils import timezone
from rest_framework.test import APITestCase

from assist.llm import LLMUnavailable
from .classify import classify
from .interests import calculate_interests
from .models import ActionLog, UserInterest
from .scoring import recommend_actions
from .serializers import normalize_url


LOG_URL = "/api/action-logs/"
RECOMMEND_URL = "/api/function-recommendations/"
HISTORY_URL = "/api/users/me/action-logs/"
INTEREST_URL = "/api/users/me/interests/"


class ClassificationTests(SimpleTestCase):
    def test_function_rules_and_long_article(self):
        examples = {
            "통합검색": "search", "로그인": "login", "회원 가입": "login", "민원 신청": "apply",
            "민원 조회": "lookup", "예약하기": "apply", "결제하기": "pay", "주문": "pay",
            "고객센터": "support", "더 보기": "nav", "홈": "nav",
            "올해 달라지는 민원 신청 방법과 지역별 지원 내용을 한눈에 알아보세요": "content",
        }
        for label, expected in examples.items():
            with self.subTest(label=label):
                self.assertEqual(classify(label), expected)

    def test_url_normalization(self):
        self.assertEqual(
            normalize_url("https://WWW.DAUM.NET/news/%31%32%33/abcdefghijklmnopqrstuvwx?q=secret#fragment"),
            ("www.daum.net", "/news/:id/:id"),
        )


@patch.dict(os.environ, {"LLM_MOCK": "True"})
class RecommendApiTests(APITestCase):
    def setUp(self):
        self.user = get_user_model().objects.create_user(username="recommend_me")
        self.other = get_user_model().objects.create_user(username="recommend_other")
        self.client.force_authenticate(self.user)
        self.now = timezone.now()

    def log(self, **kwargs):
        defaults = {
            "user": self.user, "domain": "www.daum.net", "url_pattern": "/",
            "action_label": "통합검색", "function_type": "search", "topic": "news", "clicked_at": self.now,
        }
        return ActionLog.objects.create(**(defaults | kwargs))

    def actions(self, labels=None):
        labels = labels or ["통합검색", "민원 조회", "홈", "오늘의 스포츠", "날씨", "도움말"]
        return [{"id": f"a{index}", "no": index + 1, "label": label, "kind": "button"} for index, label in enumerate(labels)]

    def recommend(self, actions=None, url="https://www.daum.net/"):
        return self.client.post(RECOMMEND_URL, {"url": url, "actions": self.actions() if actions is None else actions}, format="json")

    def test_private_endpoints_require_authentication(self):
        self.client.force_authenticate(None)
        self.assertEqual(self.client.post(LOG_URL, {}).status_code, 401)
        self.assertEqual(self.client.get(HISTORY_URL).status_code, 401)
        self.assertEqual(self.client.get(INTEREST_URL).status_code, 401)
        self.assertEqual(self.client.put(INTEREST_URL, {}).status_code, 401)

    def test_logging_normalization_and_duplicate_window(self):
        payload = {"url": "https://www.daum.net/news/123/abcdefghijklmnopqrstuvwx?token=hidden#secret", "action_label": "통합검색", "topic": "news", "was_recommended": True}
        first = self.client.post(LOG_URL, payload, format="json")
        second = self.client.post(LOG_URL, payload | {"url": payload["url"].replace("123", "456")}, format="json")
        self.assertEqual(first.status_code, 201)
        self.assertEqual(second.status_code, 201)
        self.assertEqual(first.data["id"], second.data["id"])
        log = ActionLog.objects.get()
        self.assertEqual(log.domain, "www.daum.net")
        self.assertEqual(log.url_pattern, "/news/:id/:id")
        self.assertEqual(log.function_type, "search")
        self.assertTrue(log.was_recommended)
        ActionLog.objects.filter(pk=log.pk).update(clicked_at=self.now - timedelta(seconds=3))
        self.client.post(LOG_URL, payload, format="json")
        self.assertEqual(ActionLog.objects.count(), 2)

    def test_duplicate_is_scoped_to_user_page_and_label(self):
        payload = {"url": "https://www.daum.net/", "action_label": "통합검색"}
        self.client.post(LOG_URL, payload, format="json")
        self.client.post(LOG_URL, payload | {"action_label": "민원 조회"}, format="json")
        self.client.post(LOG_URL, payload | {"url": "https://www.daum.net/news"}, format="json")
        self.client.force_authenticate(self.other)
        self.client.post(LOG_URL, payload, format="json")
        self.assertEqual(ActionLog.objects.count(), 4)

    def test_rejects_sensitive_labels_and_invalid_input(self):
        for label in ("123456789012", "카드 1234-5678-9012-3456", "１２３４５６７８９０１２", "비밀번호: example-secret", "password=test", "", "가" * 101):
            with self.subTest(label=label):
                response = self.client.post(LOG_URL, {"url": "https://www.daum.net/", "action_label": label}, format="json")
                self.assertEqual(response.status_code, 400)
        for url in ("ftp://www.daum.net/", "javascript:alert(1)", "https://user:pass@www.daum.net/", "https://www.daum.net:99999/", "https://www.daum.net/" + "short/" * 50):
            self.assertEqual(self.client.post(LOG_URL, {"url": url, "action_label": "검색"}, format="json").status_code, 400)
        self.assertEqual(self.client.post(LOG_URL, {"url": "https://www.daum.net/", "action_label": "검색", "topic": "unknown"}, format="json").status_code, 400)
        self.assertEqual(ActionLog.objects.count(), 0)

    def test_anonymous_recommendation_has_no_personal_signal(self):
        self.log(action_label="오늘의 스포츠")
        self.client.force_authenticate(None)
        response = self.recommend()
        self.assertEqual(response.status_code, 200)
        sports = next(item for item in response.data if item["label"] == "오늘의 스포츠")
        self.assertAlmostEqual(sports["score"], 0.3 * 0.25 + 0.2 * 0.5 + 0.3, places=6)
        self.assertEqual(sports["reason"], "최근 30일 다른 이용자의 이 페이지 클릭 중 100%예요")

    def test_other_users_popular_action_ranks_first(self):
        for _ in range(9):
            self.log(user=self.other, action_label="민원 조회")
        self.log(user=self.other, action_label="홈")
        response = self.recommend()
        self.assertEqual(len(response.data), 5)
        self.assertEqual(response.data[0]["label"], "민원 조회")
        self.assertEqual(response.data[0]["reason"], "최근 30일 다른 이용자의 이 페이지 클릭 중 90%예요")

    def test_group_excludes_self_old_and_different_pages(self):
        self.log(action_label="홈", clicked_at=self.now - timedelta(days=50))
        self.log(user=self.other, action_label="홈", clicked_at=self.now - timedelta(days=31))
        self.log(user=self.other, action_label="홈", domain="plus.gov.kr")
        self.log(user=self.other, action_label="홈", url_pattern="/elsewhere")
        response = self.recommend()
        home = next(item for item in response.data if item["label"] == "홈")
        self.assertAlmostEqual(home["score"], 0.3 * 0.15 + 0.2 * (1 - 2 / 6) + 0.2, places=6)
        self.assertEqual(home["reason"], "자주 누르신 기능이에요")

    def test_limits_empty_and_small_lists(self):
        self.assertEqual(self.recommend([]).data, [])
        for size in (1, 2, 3, 5, 200):
            response = self.recommend(self.actions([f"기능 {index}" for index in range(size)]))
            self.assertEqual(response.status_code, 200)
            self.assertEqual(len(response.data), min(size, 5))
        self.assertEqual(self.recommend(self.actions(["기능"] * 201)).status_code, 400)
        self.assertEqual(self.recommend([{"id": "a", "no": 0, "label": "검색", "kind": "button"}]).status_code, 400)
        duplicate = self.actions(["검색", "조회"])
        duplicate[1]["id"] = duplicate[0]["id"]
        self.assertEqual(self.recommend(duplicate).status_code, 400)

    def test_structure_penalizes_long_labels_and_clamps_sparse_numbers(self):
        actions = self.actions(["홈", "메뉴", "아주 긴 기사 제목으로 스물다섯 글자를 넘는 제목을 여기에 적어요"])
        actions[1]["no"] = 100
        results = {item["id"]: item for item in recommend_actions("www.daum.net", "/", actions, AnonymousUser())}
        self.assertAlmostEqual(results["a0"]["score"], 0.045 + 0.2)
        self.assertAlmostEqual(results["a1"]["score"], 0.045)
        self.assertAlmostEqual(results["a2"]["score"], 0.075 + 0.2 / 3 * 0.5, places=6)

    def test_history_periods_use_local_midnight_and_monday(self):
        fixed = datetime(2026, 12, 16, 3, tzinfo=dt_timezone.utc)  # 한국 수요일 정오
        self.log(clicked_at=datetime(2026, 12, 15, 15, tzinfo=dt_timezone.utc), was_recommended=True)
        self.log(clicked_at=datetime(2026, 12, 15, 14, 59, tzinfo=dt_timezone.utc))
        self.log(clicked_at=datetime(2026, 12, 13, 15, tzinfo=dt_timezone.utc))
        self.log(clicked_at=datetime(2026, 12, 13, 14, 59, tzinfo=dt_timezone.utc))
        self.log(user=self.other, clicked_at=fixed)
        with patch("recommend.views.timezone.now", return_value=fixed):
            today = self.client.get(HISTORY_URL, {"period": "today"}).data
            week = self.client.get(HISTORY_URL, {"period": "week"}).data
            all_logs = self.client.get(HISTORY_URL, {"period": "all"}).data
        self.assertEqual(today["total"], 1)
        self.assertEqual(week["total"], 3)
        self.assertEqual(all_logs["total"], 4)
        self.assertEqual(today["recommended_ratio"], 1)
        self.assertAlmostEqual(week["recommended_ratio"], 1 / 3)
        self.assertEqual(all_logs["recommended_ratio"], 0.25)
        self.assertEqual(self.client.get(HISTORY_URL, {"period": "invalid"}).status_code, 400)

    def test_history_empty_top_five_topics_and_latest_twenty(self):
        self.assertEqual(self.client.get(HISTORY_URL).data["recommended_ratio"], 0)
        for index in range(24):
            self.log(action_label=f"기능 {index % 6}", topic="sports", clicked_at=self.now - timedelta(minutes=index))
        self.log(domain="plus.gov.kr", topic="government")
        data = self.client.get(HISTORY_URL).data
        self.assertEqual(len(data["recent"]), 20)
        self.assertEqual(len(data["sites"]), 2)
        self.assertEqual(len(next(site for site in data["sites"] if site["domain"] == "www.daum.net")["actions"]), 5)
        self.assertEqual(data["topics"][0], {"topic": "sports", "label": "스포츠", "count": 24})

    def test_manual_defaults_validation_and_persistence(self):
        data = self.client.get(INTEREST_URL).data
        self.assertEqual(data["mode"], "manual")
        self.assertEqual(data["topics"], [])
        self.assertEqual(len(data["choices"]), 14)
        invalid = [
            {"topics": ["unknown"]}, {"pinned": ["unknown"]}, {"mode": "other"},
            {"topics": ["news", "sports", "finance", "shopping", "map", "food"]},
            {"pinned": ["news", "sports", "finance", "shopping", "map", "food"]},
            {"topics": ["news", "news"]}, {"reason": "임의 변경"}, {"previous_topics": []},
            {"topics": ["news", "sports", "finance", "shopping", "map"], "pinned": ["food"]},
        ]
        for payload in invalid:
            self.assertEqual(self.client.put(INTEREST_URL, payload, format="json").status_code, 400)
        response = self.client.put(INTEREST_URL, {"mode": "manual", "topics": ["news"], "pinned": ["news"]}, format="json")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(self.client.get(INTEREST_URL).data["topics"], ["news"])
        self.client.force_authenticate(self.other)
        self.assertEqual(self.client.get(INTEREST_URL).data["topics"], [])

    @patch("recommend.interests.request_json")
    def test_auto_rule_mock_never_calls_llm_and_can_undo(self, ask):
        self.client.put(INTEREST_URL, {"topics": ["mail"], "pinned": ["mail"]}, format="json")
        for topic, count in [("sports", 5), ("news", 4), ("weather", 3), ("food", 1)]:
            for _ in range(count):
                self.log(topic=topic)
        self.log(topic="travel", clicked_at=self.now - timedelta(days=31))
        self.log(user=self.other, topic="health")
        response = self.client.put(INTEREST_URL, {"mode": "auto"}, format="json")
        self.assertEqual(response.data["topics"], ["mail", "sports", "news", "weather"])
        self.assertEqual(response.data["previous_topics"], ["mail"])
        self.assertIn("최근 30일", response.data["reason"])
        ask.assert_not_called()
        restored = self.client.put(INTEREST_URL, {"mode": "manual", "topics": response.data["previous_topics"], "pinned": ["mail"]}, format="json")
        self.assertEqual(restored.data["topics"], ["mail"])
        self.assertEqual(self.client.get(INTEREST_URL).data["topics"], ["mail"])

    def test_auto_refresh_threshold_and_preserves_previous_when_unchanged(self):
        interest = UserInterest.objects.create(user=self.user, mode="auto", topics=["news"], previous_topics=["mail"], reason="이전 변경 이유", auto_checked_at=self.now)
        for _ in range(20):
            self.log(topic="sports", clicked_at=self.now + timedelta(seconds=1))
        with patch("recommend.interests.timezone.now", return_value=self.now + timedelta(seconds=2)):
            self.assertEqual(self.client.get(INTEREST_URL).data["topics"], ["news"])
            self.log(topic="sports", clicked_at=self.now + timedelta(seconds=1))
            self.assertEqual(self.client.get(INTEREST_URL).data["topics"], ["sports"])
        interest.refresh_from_db()
        self.assertEqual(interest.previous_topics, ["news"])
        with patch("recommend.interests.timezone.now", return_value=self.now + timedelta(days=1, seconds=2)):
            data = self.client.get(INTEREST_URL).data
        self.assertEqual(data["previous_topics"], ["news"])
        interest.refresh_from_db()
        self.assertEqual(interest.auto_checked_at, self.now + timedelta(days=1, seconds=2))

    @patch("recommend.interests.request_json")
    def test_auto_without_history_and_five_pins(self, ask):
        pins = ["mail", "food", "health", "shopping", "travel"]
        response = self.client.put(INTEREST_URL, {"mode": "auto", "pinned": pins}, format="json")
        self.assertEqual(response.data["topics"], pins)
        self.assertIn("기록이 없어", response.data["reason"])
        self.log(topic="sports")
        response = self.client.put(INTEREST_URL, {"mode": "auto"}, format="json")
        self.assertEqual(response.data["topics"], pins)
        ask.assert_not_called()

    @patch("recommend.interests.model_config", return_value=("endpoint", "key", "model"))
    @patch("recommend.interests.request_json")
    def test_llm_only_receives_aggregates_and_filters_topics(self, ask, config):
        self.log(topic="sports", action_label="서버 밖으로 보내지 않을 라벨", url_pattern="/private-path")
        ask.return_value = {"topics": ["unknown", "sports", "sports", "food", {"bad": True}], "reason": "스포츠를 자주 이용하셨어요."}
        topics, reason = calculate_interests(self.user, ["mail"], self.now)
        self.assertEqual(topics, ["mail", "sports"])
        self.assertEqual(reason, "스포츠를 자주 이용하셨어요.")
        self.assertEqual(ask.call_args.args[2], {"topics": {"sports": 1}, "domains": ["www.daum.net"]})

    @patch("recommend.interests.model_config", return_value=("endpoint", "key", "model"))
    @patch("recommend.interests.request_json")
    def test_bad_llm_response_and_failure_use_rules(self, ask, config):
        self.log(topic="news")
        for result in ({"topics": ["unknown"], "reason": "잘못된 결과"}, {"topics": "news"}, {"topics": ["news"], "reason": ""}, None):
            ask.return_value = result
            topics, reason = calculate_interests(self.user, [], self.now)
            self.assertEqual(topics, ["news"])
            self.assertIn("최근 30일", reason)
        ask.side_effect = LLMUnavailable
        self.assertEqual(calculate_interests(self.user, [], self.now)[0], ["news"])


class RecommendFixtureTests(APITestCase):
    fixtures = ["community_examples", "recommend_examples"]

    def test_fixture_users_counts_and_popular_recommendation(self):
        self.assertEqual(ActionLog.objects.count(), 60)
        self.assertEqual(set(ActionLog.objects.values_list("user_id", flat=True)), {1001, 1002, 1003})
        actions = [{"id": "search", "no": 1, "label": "검색하기", "kind": "button"}]
        with patch("recommend.scoring.timezone.now", return_value=datetime(2026, 12, 19, tzinfo=dt_timezone.utc)):
            result = self.client.post(RECOMMEND_URL, {"url": "https://plus.gov.kr/", "actions": actions}, format="json")
        self.assertEqual(result.status_code, 200)
        self.assertEqual(result.data[0]["reason"], "최근 30일 다른 이용자의 이 페이지 클릭 중 90%예요")


class SeedTests(APITestCase):
    def test_recent_demo_and_existing_data_protection(self):
        from django.core.management import call_command, CommandError
        call_command("seed_demo")
        self.assertEqual(ActionLog.objects.filter(clicked_at__gte=timezone.now() - timedelta(days=30)).count(), 60)
        with self.assertRaises(CommandError):
            call_command("seed_demo")
