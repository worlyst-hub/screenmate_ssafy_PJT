from django.conf import settings
from django.http import FileResponse
from django.urls import re_path
from .urls import urlpatterns as api_patterns


def frontend(request):
    return FileResponse((settings.WEB_DIST / "index.html").open("rb"), content_type="text/html")


urlpatterns = [*api_patterns, re_path(r"^(?!(?:api|admin|assets|static)(?:/|$)).*$", frontend)]
