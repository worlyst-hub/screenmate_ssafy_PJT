from django.urls import path

from .views import TermDetail, TermList

urlpatterns = [
    path("easy-terms/", TermList.as_view(), name="easy-term-list"),
    path("easy-terms/<int:pk>/", TermDetail.as_view(), name="easy-term-detail"),
]
