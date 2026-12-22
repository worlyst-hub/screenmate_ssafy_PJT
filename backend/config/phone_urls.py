"""Only the phone SPA, one-time pairing and token-checked uploads."""
from django.conf import settings
from django.urls import path, re_path
from django.views.static import serve
from remote.views import PairByCode, UtteranceList

dist = settings.BASE_DIR.parent / "web" / "dist"
urlpatterns = [
    re_path(r"^remote/p[\w-]{31}/?$", serve, {"path": "index.html", "document_root": dist}),
    re_path(r"^assets/(?P<path>[\w.-]+\.(?:js|css|woff2|png|svg))$", serve, {"document_root": dist / "assets"}),
    path("api/voice-sessions/<int:pk>/utterances/",
         UtteranceList.as_view(http_method_names=["post"], authentication_classes=[])),
    re_path(r"^api/voice-sessions/(?P<code>p[\w-]{31})/$", PairByCode.as_view(http_method_names=["patch"])),
]
