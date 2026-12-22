"""Initialize a dedicated database and start the single-site deployment."""
import os
import sys
import django
from django.core.management import call_command
from django.db import connection

os.environ["DJANGO_SETTINGS_MODULE"] = "config.production"
django.setup()
from lexicon.models import EasyTerm

with connection.cursor() as cursor:
    cursor.execute("CREATE SCHEMA IF NOT EXISTS screenmate")
    cursor.execute("REVOKE ALL ON SCHEMA screenmate FROM PUBLIC")
call_command("migrate", interactive=False)
if not EasyTerm.objects.exists():
    call_command("loaddata", "easy_terms")
call_command("collectstatic", interactive=False, verbosity=0)
os.execl(sys.executable, sys.executable, "-m", "gunicorn", "config.wsgi:application", "--bind",
          "0.0.0.0:" + os.getenv("PORT", "8000"), "--no-control-socket", "--threads", "4", "--timeout", "60")
