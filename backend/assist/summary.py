"""A key-free baseline that keeps the sample's source facts."""

import re

EASY_TERMS = {
    "신청 대상": "신청할 수 있는 사람",
    "구비 서류": "준비할 서류",
    "지참": "가져오기",
    "온라인 접수": "인터넷으로 신청",
    "소프트웨어": "프로그램",
    "드라이버": "기기를 컴퓨터에서 쓸 수 있게 하는 프로그램",
    "운영체제": "윈도우 같은 컴퓨터의 기본 프로그램",
    "이용하실 수 있습니다": "이용할 수 있어요",
    "확인하시기 바랍니다": "확인하세요",
}
BOUNDARY = re.compile(r"(?<=[.!?。])\s+|[\r\n]+")
BOILERPLATE = re.compile(r"쿠키|광고 문의|개인정보처리방침|이용약관|건너뛰기|copyright|all rights reserved", re.I)
DETAIL = re.compile(r"신청|방법|대상|안내|준비|확인|시간|기간|절차|다운로드|설치|지원|예약|문의")


def easy(text):
    for term, replacement in EASY_TERMS.items():
        text = text.replace(term, replacement)
    return text.strip()


def summarize(title, blocks, source=None):
    sentences = []
    for block in blocks:
        kind = block.get("type")
        if kind == "paragraph":
            text = block.get("text")
            parts = BOUNDARY.split(text) if isinstance(text, str) else []
        elif kind == "list" and isinstance(block.get("items"), list):
            items = [item.strip() for item in block["items"] if isinstance(item, str) and item.strip()]
            parts = ["목록에는 " + ", ".join(items) + " 항목이 있어요."] if items else []
        else:
            continue

        for part in parts:
            text = easy(part)
            if source == "current-tab":
                if len(text) < 8 or BOILERPLATE.search(text):
                    continue
                text = text.replace("인터넷으로 신청가 가능합니다", "인터넷으로 신청할 수 있어요")
            if text and len(text) <= 300 and text not in sentences:
                sentences.append(text)
            if source is None and len(sentences) == 3:
                return {"title": easy(title), "sentences": sentences}

    if not sentences:
        raise ValueError("No supported content")
    if source == "current-tab":
        keywords = {word for word in re.findall(r"[가-힣A-Za-z0-9]{2,}", title.lower())}
        def score(item):
            index, text = item
            words = set(re.findall(r"[가-힣A-Za-z0-9]{2,}", text.lower()))
            return min(4, len(words & keywords)) + bool(DETAIL.search(text)) - index / 20

        picked = []
        used = []
        budget = 200
        for index, line in sorted(enumerate(sentences), key=score, reverse=True):
            words = set(re.findall(r"[가-힣A-Za-z0-9]+", line.casefold()))
            if not words or any(len(words & prev) / len(words | prev) >= .65 for prev in used):
                continue
            if len(line) > budget and picked:
                continue
            if len(line) > budget:
                line = line[:budget - 1].rsplit(" ", 1)[0] + "…"
            picked.append((index, line))
            used.append(words)
            budget -= len(line)
            if len(picked) >= min(3, (len(sentences) + 1) // 2):
                break
        if not picked:
            raise ValueError("No meaningful text")
        sentences = [text for _, text in sorted(picked)]
    return {"title": easy(title), "sentences": sentences}
