from django.db.models import BooleanField, Count, Exists, OuterRef, Value
from django.shortcuts import get_object_or_404
from rest_framework import generics, permissions, status
from rest_framework.pagination import PageNumberPagination
from rest_framework.response import Response
from rest_framework.views import APIView

from .models import Comment, Post, PostLike
from .serializers import CommentSerializer, PostSerializer


class IsAuthorOrReadOnly(permissions.BasePermission):
    message = "내가 쓴 글이나 댓글만 고치거나 지울 수 있어요."

    def has_object_permission(self, request, view, obj):
        return (request.method in permissions.SAFE_METHODS
                or obj.user_id == request.user.pk
                or (request.method == "DELETE" and request.user.is_staff))


class PostPagination(PageNumberPagination):
    page_size = 10


class PostQueryMixin:
    serializer_class = PostSerializer
    permission_classes = [permissions.IsAuthenticatedOrReadOnly, IsAuthorOrReadOnly]

    def get_queryset(self):
        user = self.request.user
        liked = (Exists(PostLike.objects.filter(post_id=OuterRef("pk"), user=user))
                 if user.is_authenticated else Value(False, output_field=BooleanField()))
        return Post.objects.select_related("user").annotate(
            like_count=Count("likes", distinct=True),
            comment_count=Count("comments", distinct=True), liked=liked,
        ).order_by("-created_at", "-pk")


class PostListView(PostQueryMixin, generics.ListCreateAPIView):
    pagination_class = PostPagination

    def get_queryset(self):
        queryset = super().get_queryset()
        for field in ("category", "target"):
            value = self.request.query_params.get(field)
            if value:
                queryset = queryset.filter(**{field: value})
        return queryset

    def perform_create(self, serializer):
        post = serializer.save(user=self.request.user)
        serializer.instance = super().get_queryset().get(pk=post.pk)


class PostDetailView(PostQueryMixin, generics.RetrieveUpdateDestroyAPIView):
    http_method_names = ["get", "patch", "delete", "head", "options"]


class CommentListView(generics.ListCreateAPIView):
    serializer_class = CommentSerializer
    permission_classes = [permissions.IsAuthenticatedOrReadOnly]
    pagination_class = None

    def get_queryset(self):
        post = get_object_or_404(Post, pk=self.kwargs["pk"])
        return post.comments.select_related("user")

    def perform_create(self, serializer):
        post = get_object_or_404(Post, pk=self.kwargs["pk"])
        serializer.save(post=post, user=self.request.user)


class CommentDetailView(generics.RetrieveUpdateDestroyAPIView):
    http_method_names = ["patch", "delete", "options"]
    serializer_class = CommentSerializer
    permission_classes = [permissions.IsAuthenticated, IsAuthorOrReadOnly]
    lookup_url_kwarg = "comment_id"

    def get_queryset(self):
        return Comment.objects.filter(post_id=self.kwargs["pk"])


class PostLikeView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request, pk):
        post = get_object_or_404(Post, pk=pk)
        _, created = PostLike.objects.get_or_create(post=post, user=request.user)
        return Response({"liked": True, "like_count": post.likes.count()},
                        status=status.HTTP_201_CREATED if created else status.HTTP_200_OK)

    def delete(self, request, pk):
        post = get_object_or_404(Post, pk=pk)
        post.likes.filter(user=request.user).delete()
        return Response(status=status.HTTP_204_NO_CONTENT)
