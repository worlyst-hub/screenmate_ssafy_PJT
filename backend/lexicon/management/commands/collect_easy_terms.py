import csv
import json
import unicodedata
from pathlib import Path

from django.core.management.base import BaseCommand, CommandError

FIELDS = {"연번", "단어_용어", "이표기_오표기", "대안어(안)"}


def normalized(value):
    return " ".join(unicodedata.normalize("NFC", value or "").split())


class Command(BaseCommand):
    help = "국립국어원 공개 CSV를 정제하여 Django fixture를 만듭니다."

    def add_arguments(self, parser):
        parser.add_argument("csv_path", type=Path)
        parser.add_argument("--output", type=Path, default=Path("lexicon/fixtures/easy_terms.json"))

    def handle(self, *args, **options):
        source = options["csv_path"]
        output = options["output"]
        records = []
        seen = set()
        raw = 0
        try:
            with source.open(encoding="utf-8-sig", newline="") as stream:
                reader = csv.DictReader(stream)
                if not FIELDS.issubset(reader.fieldnames or []):
                    raise CommandError("국립국어원 CSV의 열 이름을 확인해 주세요.")
                for row in reader:
                    raw += 1
                    term = normalized(row["단어_용어"])
                    alternative = normalized(row["대안어(안)"])
                    pair = (term.casefold(), alternative.casefold())
                    if not term or not alternative or pair[0] == pair[1] or pair in seen:
                        continue
                    row_id = int(row["연번"])
                    records.append({
                        "model": "lexicon.easyterm", "pk": row_id,
                        "fields": {"term": term, "alternative": alternative,
                                   "variants": normalized(row["이표기_오표기"]), "source_row": row_id},
                    })
                    seen.add(pair)
        except (OSError, UnicodeError, ValueError) as error:
            raise CommandError("CSV를 읽지 못했습니다: " + str(error)) from error
        if not records:
            raise CommandError("저장할 용어가 없습니다.")
        output.parent.mkdir(parents=True, exist_ok=True)
        output.write_text(json.dumps(records, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
        self.stdout.write(self.style.SUCCESS(f"원본 {raw}행 → 유효 용어·대체어 {len(records)}쌍: {output}"))
