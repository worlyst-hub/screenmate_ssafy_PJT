"""Initialize a dedicated database and start the single-site deployment."""
import os
import sys
from zipfile import ZIP_DEFLATED, ZipFile
from django.conf import settings
import django
from django.core.management import call_command
from django.db import connection

os.environ["DJANGO_SETTINGS_MODULE"] = "config.production"
django.setup()
from lexicon.models import EasyTerm

# Render supplies the public hostname at runtime. Only the validated origin goes into the ZIP.
template = settings.BASE_DIR.parent / "extension-template"
if template.is_dir():
    with ZipFile(settings.WEB_DIST / "ScreenMate.zip", "w", ZIP_DEFLATED) as package:
        for file in template.rglob("*"):
            if file.is_file():
                data = file.read_bytes()
                if file.suffix in {".js", ".json"}:
                    data = data.replace(b"https://screenmate-build.invalid", os.environ["SCREENMATE_WEB_ORIGIN"].encode())
                package.writestr("dist/" + file.relative_to(template).as_posix(), data)

with connection.cursor() as cursor:
    cursor.execute("CREATE SCHEMA IF NOT EXISTS screenmate")
    cursor.execute("REVOKE ALL ON SCHEMA screenmate FROM PUBLIC")
call_command("migrate", interactive=False)
if not EasyTerm.objects.exists():
    call_command("loaddata", "easy_terms")
call_command("collectstatic", interactive=False, verbosity=0)
os.execl(sys.executable, sys.executable, "-m", "gunicorn", "config.wsgi:application", "--bind",
          "0.0.0.0:" + os.getenv("PORT", "8000"), "--no-control-socket", "--threads", "4", "--timeout", "60")
