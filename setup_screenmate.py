"""Prepare a local ScreenMate checkout without overwriting existing secrets or user data."""
import argparse
import os
from pathlib import Path
import secrets
import shutil
import subprocess
import sys
import venv

root = Path(__file__).resolve().parent
backend = root / "backend"
python = backend / "venv" / ("Scripts/python.exe" if os.name == "nt" else "bin/python")
npm = shutil.which("npm")


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--demo", action="store_true", help="빈 DB에만 예시 게시글과 추천 기록 추가")
    args = parser.parse_args()
    if not npm or sys.version_info < (3, 11):
        raise SystemExit("Python 3.11 이상과 Node.js LTS, npm이 필요합니다.")
    if not python.exists():
        venv.create(backend / "venv", with_pip=True)
    subprocess.run([python, "-m", "pip", "install", "-r", "requirements.txt"], cwd=backend, check=True)
    for folder in (backend, root / "web", root / "extension"):
        env = folder / ".env"
        if not env.exists():
            sample = (folder / ".env.example").read_text(encoding="utf8")
            with env.open("x", encoding="utf8") as file:
                env.chmod(0o600)
                file.write(sample.replace("replace-with-a-local-development-secret", secrets.token_urlsafe(50)))

    def manage(*command):
        subprocess.run([python, "manage.py", *command], cwd=backend, check=True)

    manage("migrate", "--noinput")
    manage("shell", "-c", "from lexicon.models import EasyTerm; from django.core.management import call_command; "
           "EasyTerm.objects.exists() or call_command('loaddata','easy_terms')")
    if args.demo:
        manage("seed_demo")
    for folder in (root / "extension", root / "web"):
        subprocess.run([npm, "install", "--no-audit", "--no-fund"], cwd=folder, check=True)
        subprocess.run([npm, "run", "build"], cwd=folder, check=True)
    prefix = "& " if os.name == "nt" else ""
    print("준비 완료. 새 터미널 두 개에서 아래 명령을 각각 실행하세요.\n"
          f'{prefix}"{python}" "{backend / "manage.py"}" runserver\n'
          f'npm --prefix "{root / "web"}" run dev')


if __name__ == "__main__":
    main()
