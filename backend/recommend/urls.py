from django.urls import path

from .views import ActionLogView, FunctionRecommendationView, MyActionLogsView, MyInterestsView


urlpatterns = [
    path("action-logs/", ActionLogView.as_view()),
    path("function-recommendations/", FunctionRecommendationView.as_view()),
    path("users/me/action-logs/", MyActionLogsView.as_view()),
    path("users/me/interests/", MyInterestsView.as_view()),
]
