from urllib.parse import urlencode
import os
import re
from html import unescape
from urllib.parse import urlsplit

import requests
from rest_framework import serializers
from rest_framework.response import Response

from .views import AssistView, mask_sensitive

NAVER_URL = "https://naverapihub.apigw.ntruss.com/search/v1/webkr"


class SearchInput(serializers.Serializer):
    query = serializers.CharField(max_length=200)


def plain(value):
    return unescape(re.sub(r"<[^>]+>", "", value)) if isinstance(value, str) else ""


class SearchView(AssistView):
    def get(self, request):
        params = SearchInput(data=request.query_params)
        params.is_valid(raise_exception=True)
        client_id = os.environ.get("NAVER_CLIENT_ID", "").strip()
        secret = os.environ.get("NAVER_CLIENT_SECRET", "").strip()
        query = mask_sensitive(params.validated_data["query"])
        if request.query_params.get("provider") != "naver" or not client_id or not secret:
            url = "https://search.daum.net/search?" + urlencode({"q": query})
            return Response({"provider": "link", "query": query, "items": [{
                "title": "다음에서 검색 결과 열기", "url": url,
                "description": "링크를 누르면 검색어가 다음으로 전달돼요.",
            }]})
        try:
            upstream = requests.get(
                NAVER_URL,
                params={"query": query, "display": 5, "format": "json"},
                headers={"X-NCP-APIGW-API-KEY-ID": client_id, "X-NCP-APIGW-API-KEY": secret},
                timeout=(4, 8),
                allow_redirects=False,
            )
            if upstream.status_code == 429:
                return Response({"detail": "네이버 검색 한도에 도달했어요. 나중에 다시 검색해 주세요."}, status=429)
            if upstream.status_code in (401, 403):
                return Response({"detail": "네이버 검색 키와 웹문서 검색 구독 상태를 확인해 주세요."}, status=503)
            upstream.raise_for_status()
            items = []
            for item in upstream.json()["items"]:
                url = item.get("link", "")
                parsed = urlsplit(url) if isinstance(url, str) else None
                if parsed and parsed.scheme in ("http", "https") and parsed.hostname:
                    items.append({"title": plain(item.get("title")), "url": url, "description": plain(item.get("description"))})
        except (requests.RequestException, ValueError, KeyError, TypeError, AttributeError):
            return Response({"detail": "네이버 검색을 가져오지 못했어요."}, status=502)
        return Response({"provider": "Naver", "query": query, "items": items})
