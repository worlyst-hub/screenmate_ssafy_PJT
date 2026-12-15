from django.urls import path

from .answers import AnswerView
from .neural import NeuralSpeechView
from .azure_speech import TranscriptionView
from .search import SearchView
from .search_query import SearchQueryView
from .views import SummaryView

urlpatterns = [
    path("answers/", AnswerView.as_view(), name="answer-create"),
    path("summaries/", SummaryView.as_view(), name="summary-create"),
    path("speech/", NeuralSpeechView.as_view(), name="summary-speech"),
    path("transcriptions/", TranscriptionView.as_view(), name="speech-transcription"),
    path("search/", SearchView.as_view(), name="naver-search"),
    path("search-query/", SearchQueryView.as_view(), name="speech-search-query"),
]
