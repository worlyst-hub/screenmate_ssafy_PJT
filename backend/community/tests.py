from django.contrib.auth import get_user_model
from django.db import connection
from django.test.utils import CaptureQueriesContext
from rest_framework.test import APITestCase

from accounts.serializers import UserSettingSerializer
from .models import Comment, Post, PostLike


class CommunityTests(APITestCase):
    @classmethod
    def setUpTestData(cls):
        cls.owner = get_user_model().objects.create_user(username="owner", nickname="나눔이")
        cls.other = get_user_model().objects.create_user(username="other")
        cls.staff = get_user_model().objects.create_user(username="staff", is_staff=True)
        cls.post = Post.objects.create(user=cls.owner, target="low_vision", title="큰 글씨", content="함께 써요")

    def login(self, user=None):
        self.client.force_authenticate(user=user or self.owner)

    def detail(self, post=None):
        return f"/api/posts/{(post or self.post).pk}/"

    def payload(self, **kwargs):
        return {"target": "low_vision", "title": "큰 글씨", "content": "함께 써요", **kwargs}

    def test_public_reads_and_authenticated_writes(self):
        for url in ["/api/posts/", self.detail(), self.detail() + "comments/"]:
            self.assertEqual(self.client.get(url).status_code, 200)
            self.assertEqual(self.client.post(url, {}, format="json").status_code, 401)
        self.assertEqual(self.client.post(self.detail() + "likes/").status_code, 401)
        self.assertEqual(self.client.get("/api/posts/99999/").status_code, 404)
        self.assertEqual(self.client.get("/api/posts/99999/comments/").status_code, 404)

    def test_snapshot_and_validation(self):
        self.login()
        response = self.client.post("/api/posts/", self.payload(setting_snapshot={"font_scale": 99}), format="json")
        self.assertEqual(response.status_code, 201)
        self.assertEqual(response.data["setting_snapshot"], UserSettingSerializer(self.owner.setting).data)
        self.assertEqual(response.data["author"], "나눔이")
        self.assertEqual(response.data["like_count"], 0)
        response = self.client.post("/api/posts/", self.payload(category="help"), format="json")
        self.assertIsNone(response.data["setting_snapshot"])
        for changes in [{"title": " "}, {"content": " "}, {"title": "가" * 101}, {"target": "unknown"}]:
            self.assertEqual(self.client.post("/api/posts/", self.payload(**changes), format="json").status_code, 400)

    def test_filter_and_pagination(self):
        for number in range(10):
            Post.objects.create(user=self.owner, target="beginner", category="help", title=str(number), content="도움")
        page = self.client.get("/api/posts/").data
        self.assertEqual(page["count"], 11)
        self.assertEqual(len(page["results"]), 10)
        self.assertIsNotNone(page["next"])
        self.assertEqual(len(self.client.get("/api/posts/?page=2").data["results"]), 1)
        self.assertEqual(self.client.get("/api/posts/?category=share&target=low_vision").data["count"], 1)
        self.assertEqual(self.client.get("/api/posts/?category=help&target=low_vision").data["count"], 0)

    def test_permissions_refresh_and_category_change(self):
        self.login(self.other)
        self.assertEqual(self.client.patch(self.detail(), {"title": "수정"}).status_code, 403)
        self.assertEqual(self.client.delete(self.detail()).status_code, 403)
        self.login()
        settings = self.owner.setting
        settings.font_scale = 2.0
        settings.save()
        response = self.client.patch(self.detail(), {"refresh_snapshot": True}, format="json")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data["setting_snapshot"]["font_scale"], 2.0)
        settings.font_scale = 1.2
        settings.save()
        response = self.client.patch(self.detail(), {"title": "수정", "setting_snapshot": {}}, format="json")
        self.assertEqual(response.data["setting_snapshot"]["font_scale"], 2.0)
        response = self.client.patch(self.detail(), {"category": "help", "refresh_snapshot": True}, format="json")
        self.assertIsNone(response.data["setting_snapshot"])
        response = self.client.patch(self.detail(), {"category": "share"}, format="json")
        self.assertEqual(response.data["setting_snapshot"]["font_scale"], 1.2)
        self.assertEqual(self.client.delete(self.detail()).status_code, 204)
        self.assertEqual(self.client.patch(self.detail(), {"title": "수정"}).status_code, 404)

    def test_likes_are_idempotent_and_counts_are_distinct(self):
        self.login()
        url = self.detail() + "likes/"
        self.assertEqual(self.client.post(url).status_code, 201)
        self.assertEqual(self.client.post(url).status_code, 200)
        self.assertEqual(PostLike.objects.count(), 1)
        PostLike.objects.create(post=self.post, user=self.other)
        for number in range(3):
            Comment.objects.create(post=self.post, user=self.other, content=str(number))
        detail = self.client.get(self.detail()).data
        self.assertEqual((detail["like_count"], detail["comment_count"], detail["liked"]), (2, 3, True))
        self.assertEqual(self.client.get("/api/posts/").data["results"][0]["liked"], True)
        self.assertEqual(self.client.delete(url).status_code, 204)
        self.assertEqual(self.client.delete(url).status_code, 204)
        self.assertFalse(self.client.get(self.detail()).data["liked"])

    def test_comments(self):
        self.login()
        url = self.detail() + "comments/"
        for content in [" ", "가" * 1001]:
            self.assertEqual(self.client.post(url, {"content": content}).status_code, 400)
        response = self.client.post(url, {"content": "도움이 되었어요"})
        self.assertEqual(response.status_code, 201)
        comment_url = f"{url}{response.data['id']}/"
        self.login(self.other)
        self.assertEqual(self.client.patch(comment_url, {"content": "다른 사람"}).status_code, 403)
        self.assertEqual(self.client.delete(comment_url).status_code, 403)
        self.assertFalse(self.client.get(url).data[0]["is_mine"])
        self.login()
        self.assertEqual(self.client.patch(comment_url, {"content": " "}).status_code, 400)
        self.assertEqual(self.client.patch(comment_url, {"content": "고맙습니다"}).data["content"], "고맙습니다")
        self.assertEqual(self.client.delete(comment_url).status_code, 204)

    def test_staff_can_delete_others_posts(self):
        self.login(self.staff)
        self.assertEqual(self.client.delete(self.detail()).status_code, 204)
        self.assertFalse(Post.objects.filter(pk=self.post.pk).exists())

    def test_staff_can_delete_others_comments(self):
        comment = Comment.objects.create(post=self.post, user=self.owner, content="댓글")
        self.login(self.staff)
        self.assertEqual(self.client.delete(f"{self.detail()}comments/{comment.pk}/").status_code, 204)
        self.assertFalse(Comment.objects.filter(pk=comment.pk).exists())

    def test_staff_cannot_edit_others_posts(self):
        self.login(self.staff)
        self.assertEqual(self.client.patch(self.detail(), {"title": "관리자 수정"}).status_code, 403)
        self.post.refresh_from_db()
        self.assertEqual(self.post.title, "큰 글씨")

    def test_can_delete_for_each_reader(self):
        Comment.objects.create(post=self.post, user=self.owner, content="댓글")
        for user, expected in [(self.owner, True), (self.staff, True), (self.other, False), (None, False)]:
            with self.subTest(user=user.username if user else "비로그인"):
                self.client.force_authenticate(user=user)
                for url in ["/api/posts/", self.detail(), self.detail() + "comments/"]:
                    with self.subTest(url=url):
                        response = self.client.get(url)
                        self.assertEqual(response.status_code, 200)
                        data = response.data
                        if url == "/api/posts/":
                            data = data["results"][0]
                        elif url.endswith("comments/"):
                            data = data[0]
                        self.assertIs(data["can_delete"], expected)
                        self.assertIs(data["is_mine"], user == self.owner)

    def test_list_query_count_is_constant(self):
        self.login()
        with CaptureQueriesContext(connection) as small:
            self.client.get("/api/posts/")
        for number in range(9):
            post = Post.objects.create(user=self.other, target="etc", title=str(number), content="내용")
            Comment.objects.create(user=self.owner, post=post, content="댓글")
            PostLike.objects.create(user=self.owner, post=post)
        with CaptureQueriesContext(connection) as large:
            response = self.client.get("/api/posts/")
        self.assertEqual(len(response.data["results"]), 10)
        self.assertEqual(len(small), len(large))
        self.assertLessEqual(len(large), 3)
