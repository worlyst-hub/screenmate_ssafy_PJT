"""QR 시연용 별도 프로세스. 터널은 이 프로세스에만 연결한다."""
from urllib.parse import urlsplit
from django.core.exceptions import ImproperlyConfigured

import os
from .settings import *  # noqa: F403

origin = urlsplit(os.environ.get("SCREENMATE_WEB_ORIGIN", ""))
if origin.scheme != "https" or not origin.hostname:
    raise ImproperlyConfigured("SCREENMATE_WEB_ORIGIN에 휴대폰 전용 HTTPS 주소를 설정하세요.")
if SECRET_KEY.startswith(("replace-", "development-only")):
    raise ImproperlyConfigured("backend/.env에 새 SECRET_KEY를 지정하세요.")
DEBUG = False
ALLOWED_HOSTS = [origin.hostname, "localhost", "127.0.0.1"]
ROOT_URLCONF = "config.phone_urls"
CORS_ALLOWED_ORIGINS = []
SECURE_REFERRER_POLICY = "no-referrer"
REST_FRAMEWORK = {**REST_FRAMEWORK, "DEFAULT_RENDERER_CLASSES": ["rest_framework.renderers.JSONRenderer"]}
LOGGING = {"version": 1, "disable_existing_loggers": False,
           "loggers": {"django.server": {"handlers": [], "propagate": False}}}
