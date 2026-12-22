from django.urls import path

from .views import SimplifyView, TermDetail, TermList

urlpatterns = [
    path("simplify/", SimplifyView.as_view(), name="simplify"),
    path("easy-terms/", TermList.as_view(), name="easy-term-list"),
    path("easy-terms/<int:pk>/", TermDetail.as_view(), name="easy-term-detail"),
]
