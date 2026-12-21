from django.contrib import admin
from django.http import JsonResponse
from django.db import DatabaseError, connection
from django.urls import include, path

from accounts.views import UserSettingView


def health(request):
    try:
        with connection.cursor() as cursor:
            cursor.execute("SELECT 1")
    except DatabaseError:
        return JsonResponse({"status": "unavailable"}, status=503)
    return JsonResponse({"status": "ok"})


urlpatterns = [
    path("admin/", admin.site.urls),
    path("api/auth/registration/", include("dj_rest_auth.registration.urls")),
    path("api/auth/", include("dj_rest_auth.urls")),
    path("api/users/me/settings/", UserSettingView.as_view()),
    path("api/health/", health),
    path("api/", include("assist.urls")),
    path("api/", include("lexicon.urls")),
    path("api/", include("remote.urls")),
    path("api/", include("community.urls")),
    path("api/", include("recommend.urls")),
]
