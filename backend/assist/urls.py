from django.urls import path

from .answers import AnswerView
from .rewrite import RewriteView
from .neural import NeuralSpeechView
from .transcription import TranscriptionView
from .search import SearchView
from .search_query import SearchQueryView
from .commands import CommandHistory, CommandView
from .views import SummaryDetail, SummaryView

urlpatterns = [
    path("voice-commands/", CommandView.as_view()),
    path("users/me/voice-commands/", CommandHistory.as_view()),
    path("summaries/<str:key>/", SummaryDetail.as_view()),
    path("rewrites/", RewriteView.as_view(), name="rewrite"),
    path("answers/", AnswerView.as_view(), name="answer-create"),
    path("summaries/", SummaryView.as_view(), name="summary-create"),
    path("speech/", NeuralSpeechView.as_view(), name="summary-speech"),
    path("transcriptions/", TranscriptionView.as_view(), name="speech-transcription"),
    path("search/", SearchView.as_view(), name="naver-search"),
    path("search-query/", SearchQueryView.as_view(), name="speech-search-query"),
]
