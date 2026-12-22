from django.urls import path

from .views import PhoneHistory, PairByCode, SessionList, SessionDetail, UtteranceList

urlpatterns = [
    path("users/me/phone-history/", PhoneHistory.as_view()),
    path("voice-sessions/", SessionList.as_view(), name="voice-session-create"),
    path("voice-sessions/<int:pk>/", SessionDetail.as_view(), name="voice-session-detail"),
    path("voice-sessions/<int:pk>/utterances/", UtteranceList.as_view(), name="voice-session-utterances"),
    path("voice-sessions/<str:code>/", PairByCode.as_view(), name="voice-session-pair"),
]
