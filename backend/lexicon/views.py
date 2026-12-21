from rest_framework import generics, serializers
from rest_framework.response import Response
from rest_framework.views import APIView
from rest_framework.pagination import PageNumberPagination

from .matching import annotate_terms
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


class SimplifyInput(serializers.Serializer):
    text = serializers.CharField(max_length=5000)


class SimplifyView(APIView):
    """원문과 조사를 유지하면서 용어 첫 등장에 쉬운 표현을 덧붙인다."""

    def post(self, request):
        payload = SimplifyInput(data=request.data)
        payload.is_valid(raise_exception=True)
        text = payload.validated_data["text"]
        entries = EasyTerm.objects.values_list("term", "alternative")
        if not entries:
            return Response({"detail": "쉬운 말 사전을 먼저 불러와 주세요."}, status=503)
        annotated, matches = annotate_terms(text, entries)
        return Response({"text": annotated, "matches": matches})
