"""Single HTTPS origin behind Render's TLS terminating proxy."""
from urllib.parse import urlsplit

import dj_database_url
from django.core.exceptions import ImproperlyConfigured
from django.db.backends.signals import connection_created

from .settings import *  # noqa: F403

DEBUG = False
origin = os.environ["SCREENMATE_WEB_ORIGIN"].rstrip("/")
host = urlsplit(origin).hostname
if not host or origin != f"https://{host}" or len(SECRET_KEY) < 50 or SECRET_KEY.startswith(("replace-", "development-only")):
    raise ImproperlyConfigured("Set the HTTPS origin and a unique SECRET_KEY of at least 50 characters.")
if os.environ.get("BUILT_ORIGIN", origin) != origin:
    raise ImproperlyConfigured("Rebuild the extension after changing SCREENMATE_WEB_ORIGIN.")
ALLOWED_HOSTS = [host]
CORS_ALLOWED_ORIGINS = [origin]
CSRF_TRUSTED_ORIGINS = [origin]
SECURE_PROXY_SSL_HEADER = ("HTTP_X_FORWARDED_PROTO", "https")
SECURE_SSL_REDIRECT = True
SESSION_COOKIE_SECURE = CSRF_COOKIE_SECURE = True
SECURE_REFERRER_POLICY = "no-referrer"
SECURE_HSTS_SECONDS = 3600

db = dj_database_url.parse(os.environ["DATABASE_URL"], conn_max_age=60, conn_health_checks=True)
if db["ENGINE"] != "django.db.backends.postgresql":
    raise ImproperlyConfigured("Production requires PostgreSQL.")
db.setdefault("OPTIONS", {})["sslmode"] = "require"
DATABASES = {"default": db}


def use_app_schema(sender, connection, **kwargs):
    # Supabase's public schema can be exposed by the Data API.
    with connection.cursor() as cursor:
        cursor.execute("SET search_path TO screenmate")


connection_created.connect(use_app_schema)
STATIC_ROOT = BASE_DIR / "staticfiles"
STATIC_URL = "/static/"
WEB_DIST = BASE_DIR.parent / "web" / "dist"
WHITENOISE_ROOT = WEB_DIST
MIDDLEWARE.insert(1, "whitenoise.middleware.WhiteNoiseMiddleware")
REST_FRAMEWORK = {**REST_FRAMEWORK, "DEFAULT_RENDERER_CLASSES": ["rest_framework.renderers.JSONRenderer"]}
ROOT_URLCONF = "config.site_urls"
