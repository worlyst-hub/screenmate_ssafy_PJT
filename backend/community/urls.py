from django.urls import path

from . import views

urlpatterns = [
    path("posts/", views.PostListView.as_view()),
    path("posts/<int:pk>/", views.PostDetailView.as_view()),
    path("posts/<int:pk>/comments/", views.CommentListView.as_view()),
    path("posts/<int:pk>/comments/<int:comment_id>/", views.CommentDetailView.as_view()),
    path("posts/<int:pk>/likes/", views.PostLikeView.as_view()),
]
