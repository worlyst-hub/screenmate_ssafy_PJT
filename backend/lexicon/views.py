from rest_framework import generics, serializers
from rest_framework.pagination import PageNumberPagination

from .models import EasyTerm


class TermSerializer(serializers.ModelSerializer):
    class Meta:
        model = EasyTerm
        fields = ["id", "term", "alternative", "variants", "source_row"]


class TermPagination(PageNumberPagination):
    page_size = 30


class TermList(generics.ListAPIView):
    serializer_class = TermSerializer
    pagination_class = TermPagination

    def get_queryset(self):
        terms = EasyTerm.objects.all()
        words = self.request.query_params.get("words", "")
        query = self.request.query_params.get("q", "").strip()[:128]
        if words:
            return terms.filter(term__in=[word.strip()[:128] for word in words.split(",")[:30] if word.strip()])
        return terms.filter(term__icontains=query) if query else terms


class TermDetail(generics.RetrieveAPIView):
    serializer_class = TermSerializer
    queryset = EasyTerm.objects.all()
