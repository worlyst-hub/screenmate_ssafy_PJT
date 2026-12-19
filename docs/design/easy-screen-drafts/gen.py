# 쉬운 화면 새 시안 3개를 SVG로 만든다 (데이터: 2026-12-15 정부24 실제 수집 결과)
import os, sys
from xml.sax.saxutils import escape

OUT = sys.argv[1]
os.makedirs(OUT, exist_ok=True)
FONT = "Noto Sans KR, Malgun Gothic, sans-serif"

NOTICE_TITLE = "정부24 시스템 정기점검 (서비스 중단) 안내"
NOTICE_ITEMS = [
    "작업 일정: ‘26. 12. 18.(금) 19:30 ~ ‘26. 12. 19.(토) 15:00 (총 19시간 30분)",
    "점검 사유: 정부24 주요 시스템 오프라인 점검",
    "영향 서비스: 점검 기간 중 정부24 서비스 이용 불가",
]
FAV = ["AI국민비서", "토지(임야)대장", "주민등록등본(초본)", "자동차등록원부", "건축물대장",
       "가족관계증명서", "여권 재발급", "지방세 납세증명", "납세증명", "인감증명서",
       "농업경영체 등록 확인서 교부"]
GUIDE = ["생활·가족가이드", "가족교육", "결혼", "이사", "사망", "보건•복지", "임신•출산", "육아",
         "가족관계교육이 궁금하거나 가족센터서비스를 이용하고 싶을 때"]
SECTIONS = ["알림", "자주 찾는 서비스", "생활·가족가이드", "원스톱 서비스", "혜택알리미", "사이트 메뉴"]


class S:
    def __init__(self, w, h, bg):
        self.w, self.h, self.p = w, h, []
        self.rect(0, 0, w, h, bg)

    def rect(self, x, y, w, h, fill, r=0, stroke=None, sw=2, opacity=None):
        s = f' stroke="{stroke}" stroke-width="{sw}"' if stroke else ''
        o = f' opacity="{opacity}"' if opacity else ''
        self.p.append(f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="{r}" fill="{fill}"{s}{o}/>')

    def circle(self, cx, cy, r, fill):
        self.p.append(f'<circle cx="{cx}" cy="{cy}" r="{r}" fill="{fill}"/>')

    def text(self, x, y, t, size, fill, weight=400, anchor="start"):
        self.p.append(f'<text x="{x}" y="{y}" font-family="{FONT}" font-size="{size}" '
                      f'font-weight="{weight}" fill="{fill}" text-anchor="{anchor}">{escape(t)}</text>')

    def lines(self, x, y, t, size, fill, weight, maxw, lh=1.35):
        # 한글 기준 글자 폭 ≈ size, 영문·숫자·기호 ≈ 0.55*size
        width = lambda u: sum(size * (1.0 if ord(c) > 0x2E80 else 0.56) for c in u)
        out, cur = [], ""
        for word in t.split(" "):
            nxt = (cur + " " + word) if cur else word
            if cur and width(nxt) > maxw:
                out.append(cur); cur = word
            else:
                cur = nxt
        out.append(cur)
        for i, ln in enumerate(out):
            self.text(x, y + i * size * lh, ln.strip(), size, fill, weight)
        return len(out)

    def save(self, name):
        with open(os.path.join(OUT, name), "w", encoding="utf-8") as f:
            f.write(f'<svg xmlns="http://www.w3.org/2000/svg" width="{self.w}" height="{self.h}" '
                    f'viewBox="0 0 {self.w} {self.h}">' + "".join(self.p) + "</svg>")


def caption(s, x, y, title, ref, notes, color="#1d1d1f"):
    s.text(x, y, title, 40, color, 700)
    s.text(x, y + 44, ref, 22, "#555", 400)
    for i, n in enumerate(notes):
        s.text(x, y + 84 + i * 32, "· " + n, 22, "#333", 400)


# ───────────── 시안 A: ATM식 쪽 넘기기 ─────────────
def draft_a():
    W, H = 1440, 1600
    s = S(W, H, "#ffffff")
    caption(s, 40, 56, "시안 A · ATM식 쪽 넘기기",
            "참고: ATM·키오스크 확대 모드, 은행 앱 디자인(파랑 한 색, 모서리 4~8px, 흰 카드 + 얇은 선)",
            ["한 화면에 큰 버튼 6개만. 스크롤 대신 [다음 쪽]으로 넘김",
             "번호·글자를 가장 크게(번호 48px, 글자 34px). 구역마다 '1 / 2쪽' 표시",
             "장점: 스크롤이 어려운 분도 씀, 음성 '다음 쪽'과 잘 맞음 / 단점: 버튼이 많은 사이트는 쪽이 많아짐"])
    top = 230
    NAVY, BLUE, LINE, INK = "#041e42", "#0060f0", "#bcbcbc", "#101820"
    s.rect(0, top, W, 104, NAVY)
    s.text(48, top + 66, "정부24 · 쉬운 화면", 34, "#fff", 700)
    bx = W - 48
    for label in ["원래 화면", "읽어 주기", "가+", "가−"]:
        bw = 60 + len(label) * 26
        bx -= bw
        s.rect(bx, top + 22, bw, 60, "none", 8, "#fff", 2)
        s.text(bx + bw / 2, top + 62, label, 24, "#fff", 700, "middle")
        bx -= 16
    y = top + 136
    # 알림 (사이트 팝업): 왼쪽 주황 막대
    s.rect(48, y, W - 96, 300, "#fff8f0", 8, "#d56b01", 2)
    s.rect(48, y, 12, 300, "#d56b01")
    s.text(88, y + 52, "알림 · " + NOTICE_TITLE, 30, INK, 700)
    for i, it in enumerate(NOTICE_ITEMS):
        s.text(88, y + 104 + i * 38, "• " + it, 24, "#31373d")
    for i, lab in enumerate(["1  증명서 발급 대체 사이트 보기", "2  닫기"]):
        bw = 470 if i == 0 else 170
        bx = 88 if i == 0 else 578
        s.rect(bx, y + 214, bw, 64, BLUE, 6)
        s.text(bx + 24, y + 256, lab, 26, "#fff", 700)
    y += 332
    # 검색
    s.rect(48, y, W - 96 - 240, 96, "#fff", 8, NAVY, 3)
    s.text(80, y + 60, "안녕하세요. 무엇을 알고 싶으세요?", 28, "#676c6f")
    s.rect(W - 48 - 220, y, 220, 96, NAVY, 8)
    s.text(W - 48 - 110, y + 62, "3  검색", 32, "#fff", 700, "middle")
    y += 136
    s.text(48, y + 40, "자주 찾는 서비스", 40, INK, 700)
    s.text(W - 48, y + 40, "1 / 2쪽", 30, "#414042", 700, "end")
    y += 72
    bw, bh, gap = (W - 96 - 24) // 2, 150, 24
    for i, lab in enumerate(FAV[:6]):
        cx = 48 + (i % 2) * (bw + gap)
        cy = y + (i // 2) * (bh + gap)
        s.rect(cx, cy, bw, bh, "#fff", 8, NAVY, 3)
        s.rect(cx + 24, cy + 31, 88, 88, BLUE, 8)
        s.text(cx + 68, cy + 92, str(i + 4), 48, "#fff", 700, "middle")
        s.text(cx + 140, cy + 88, lab, 34, INK, 700)
    y += 3 * (bh + gap) + 8
    s.rect(48, y, 520, 120, "#f2f2f2", 8, LINE, 2)
    s.text(308, y + 74, "◀  이전 쪽", 34, "#959595", 700, "middle")
    s.rect(W - 48 - 520, y, 520, 120, BLUE, 8)
    s.text(W - 48 - 260, y + 74, "다음 쪽  ▶", 34, "#fff", 700, "middle")
    s.text(W / 2, y + 56, "다음 구역", 22, "#676c6f", 400, "middle")
    s.text(W / 2, y + 92, "생활·가족가이드", 26, INK, 700, "middle")
    s.save("draft-a-atm-paging.svg")


# ───────────── 시안 B: 한 줄 목록 ─────────────
def draft_b():
    W, H = 1440, 2380
    BG, INK, BLUE, LINE = "#f5f5f7", "#1d1d1f", "#0066cc", "#e0e0e0"
    s = S(W, H, BG)
    caption(s, 40, 56, "시안 B · 한 줄 목록",
            "참고: iPhone '보조 접근'·삼성 '쉬운 모드', 애플 디자인(연회색 바탕, 흰 묶음 목록, 파랑 한 색)",
            ["버튼 하나가 한 줄 전체. 긴 이름·기사 제목도 줄여 쓰지 않고 그대로 2줄까지",
             "가운데 960px 기둥에만 내용. 묶음마다 흰 둥근 상자, 줄 사이 얇은 선",
             "장점: 가장 단순, 긴 글에 강함, 휴대폰 화면과 비슷 / 단점: 버튼이 많으면 스크롤이 길어짐"])
    top = 230
    s.rect(0, top, W, 104, "#ffffff")
    s.rect(0, top + 103, W, 1, LINE)
    X, CW = (W - 960) // 2, 960
    s.text(X, top + 66, "정부24", 36, INK, 700)
    s.text(X + 140, top + 66, "쉬운 화면", 26, "#7a7a7a", 400)
    bx = X + CW
    for label, fill in [("원래 화면", BLUE), ("읽어 주기", "#e8e8ed"), ("가+", "#e8e8ed"), ("가−", "#e8e8ed")]:
        bw = 52 + len(label) * 25
        bx -= bw
        s.rect(bx, top + 24, bw, 56, fill, 28)
        s.text(bx + bw / 2, top + 61, label, 23, "#fff" if fill == BLUE else INK, 700, "middle")
        bx -= 12
    y = top + 136
    # 알림 카드
    s.rect(X, y, CW, 370, "#fff", 18)
    s.text(X + 32, y + 54, "알림", 22, "#b45309", 700)
    s.text(X + 32, y + 96, NOTICE_TITLE, 30, INK, 700)
    ly = y + 146
    for it in NOTICE_ITEMS:
        ly += s.lines(X + 32, ly, it, 23, "#333", 400, CW - 64) * 31 + 8
    s.rect(X + 32, y + 290, 420, 56, BLUE, 28)
    s.text(X + 242, y + 327, "1  증명서 발급 대체 사이트 보기", 23, "#fff", 700, "middle")
    s.rect(X + 468, y + 290, 140, 56, "#e8e8ed", 28)
    s.text(X + 538, y + 327, "2  닫기", 23, INK, 700, "middle")
    y += 402
    # 검색 (둥근 막대)
    s.rect(X, y, CW, 88, "#fff", 44, "#d2d2d7", 2)
    s.text(X + 40, y + 56, "안녕하세요. 무엇을 알고 싶으세요?", 26, "#7a7a7a")
    s.rect(X + CW - 180, y + 10, 170, 68, BLUE, 34)
    s.text(X + CW - 95, y + 55, "3  검색", 26, "#fff", 700, "middle")
    y += 128

    def group(y, title, items, start, more):
        s.text(X + 8, y + 36, title, 32, INK, 700)
        y += 60
        rows = []
        for lab in items:
            h = 104 if len(lab) < 24 else 140
            rows.append((lab, h))
        total = sum(h for _, h in rows) + (88 if more else 0)
        s.rect(X, y, CW, total, "#fff", 18)
        cy = y
        for i, (lab, h) in enumerate(rows):
            if i:
                s.rect(X + 112, cy, CW - 112, 1, LINE)
            s.circle(X + 60, cy + h / 2, 30, BLUE)
            s.text(X + 60, cy + h / 2 + 11, str(start + i), 30, "#fff", 700, "middle")
            n = 1 if h == 104 else 2
            ty = cy + h / 2 + 11 - (n - 1) * 20
            s.lines(X + 112, ty, lab, 30, INK, 600, CW - 200, 1.33)
            s.text(X + CW - 40, cy + h / 2 + 12, "›", 40, "#b0b0b5", 400, "end")
            cy += h
        if more:
            s.rect(X + 32, cy, CW - 64, 1, LINE)
            s.text(X + CW / 2, cy + 56, more, 26, BLUE, 700, "middle")
            cy += 88
        return cy + 40

    y = group(y, "자주 찾는 서비스", FAV[:6], 4, "5개 더 보기  ⌄")
    y = group(y, "생활·가족가이드", [GUIDE[0], GUIDE[1], GUIDE[2], GUIDE[8]], 13,
              "5개 더 보기  ⌄")
    s.save("draft-b-single-list.svg")


# ───────────── 시안 C: 구역 탭 + 형광펜 ─────────────
def draft_c():
    W, H = 1440, 1300
    PAPER, INK, BLUE, MARK, LINE = "#fff9f0", "#29353c", "#1d66b8", "#ffdc74", "#eaebec"
    s = S(W, H, PAPER)
    caption(s, 40, 56, "시안 C · 구역 탭 + 형광펜",
            "참고: 정부 디자인 시스템(KRDS)식 정돈된 구역, Basecamp 디자인(종이색 바탕, 노란 형광펜 강조, 파랑 한 색)",
            ["왼쪽에 구역 이름 목록, 오른쪽에는 고른 구역의 버튼만. 지금 보는 곳은 노란 형광펜",
             "검색은 오른쪽 위에 늘 고정. 사이트 팝업은 '알림' 구역 맨 위에 빨간 점",
             "장점: 포털처럼 구역이 많은 사이트에 강함 / 단점: 왼쪽·오른쪽을 오가야 해서 한 단계가 늘어남"])
    top = 230
    s.rect(0, top, W, 100, INK)
    s.text(48, top + 64, "정부24 · 쉬운 화면", 32, "#fff", 700)
    bx = W - 48
    for label in ["원래 화면", "읽어 주기", "가+", "가−"]:
        bw = 56 + len(label) * 25
        bx -= bw
        s.rect(bx, top + 22, bw, 56, "#3d4b53", 10)
        s.text(bx + bw / 2, top + 59, label, 23, "#fff", 700, "middle")
        bx -= 12
    y0 = top + 132
    # 왼쪽 구역 탭
    s.rect(48, y0, 380, 6 * 96 + 24, "#fff", 14, LINE, 2)
    for i, name in enumerate(SECTIONS):
        ty = y0 + 12 + i * 96
        if name == "자주 찾는 서비스":
            s.rect(64, ty + 10, 348, 76, MARK, 6)
        s.text(96, ty + 60, name, 29, INK, 700 if name == "자주 찾는 서비스" else 500)
        if name == "알림":
            s.circle(196, ty + 38, 9, "#dd5942")
        if i < len(SECTIONS) - 1:
            s.rect(80, ty + 95, 316, 1, LINE)
    # 오른쪽 종이
    X = 460
    CW = W - 48 - X
    s.rect(X, y0, CW, 900, "#fff", 14, LINE, 2)
    s.rect(X + 40, y0 + 36, CW - 80 - 200, 84, PAPER, 12, "#c9ced1", 2)
    s.text(X + 68, y0 + 90, "안녕하세요. 무엇을 알고 싶으세요?", 26, "#6d767b")
    s.rect(X + CW - 40 - 184, y0 + 36, 184, 84, BLUE, 12)
    s.text(X + CW - 40 - 92, y0 + 89, "3  검색", 28, "#fff", 700, "middle")
    s.rect(X + 40, y0 + 186, 330, 26, MARK)
    s.text(X + 40, y0 + 200, "자주 찾는 서비스", 42, INK, 700)
    s.text(X + CW - 40, y0 + 200, "11개", 26, "#6d767b", 400, "end")
    bw, bh, gap = (CW - 80 - 24) // 2, 112, 20
    gy = y0 + 250
    for i, lab in enumerate(FAV[:8]):
        cx = X + 40 + (i % 2) * (bw + gap)
        cy = gy + (i // 2) * (bh + gap)
        s.rect(cx, cy, bw, bh, "#fff", 12, "#c9ced1", 2)
        s.circle(cx + 52, cy + bh / 2, 30, BLUE)
        s.text(cx + 52, cy + bh / 2 + 11, str(i + 4), 30, "#fff", 700, "middle")
        s.text(cx + 104, cy + bh / 2 + 11, lab, 30, INK, 700)
    gy += 4 * (bh + gap)
    s.rect(X + 40, gy, 300, 72, PAPER, 12, "#c9ced1", 2)
    s.text(X + 190, gy + 47, "3개 더 보기  ⌄", 26, INK, 700, "middle")
    # 다음 구역으로
    s.rect(X + CW - 40 - 420, gy, 420, 72, BLUE, 12)
    s.text(X + CW - 40 - 210, gy + 47, "다음 구역: 생활·가족가이드  ▶", 24, "#fff", 700, "middle")
    s.save("draft-c-section-tabs.svg")


# ───────────── 시안 C-2: 같은 구성을 다음(daum.net) 실제 수집 결과로 ─────────────
DAUM_TABS = [("분류", "1~5"), ("기사", "6~7"), ("금융", "8~12"), ("기사", "13~17"),
             ("바로 가기", "18~20"), ("분류", "21~25"), ("기사", "26~30"), ("분류", "31~32"),
             ("기사", "33~37"), ("분류", "38~39"), ("페이지 글", ""), ("사이트 메뉴", "")]
DAUM_NEWS = [
    "김연아·손연재 이어 세 번째 주인공 될까..안세영, 3년 만에 인기 5.6배 껑충",
    "일본 축구 역사상 최초! '명장' 모리야스, 유럽 1부리그 감독 부임 임박..日 대흥분 \"오랜 염원 이뤄진다\"",
    "'245억 폭풍 투자' KIA, 대권 도전 절호의 기회!..이 포지션 큰 고민! 마지막 퍼즐 조각까지 맞출 수 있을까",
    "'또 아시아 최초 역사' 조명우, 2년 연속 월드컵 시즌 챔피언 등극",
    "'한화 복귀 NO→최대 121억 계약' 대전 예수, 인생 찬스 잡았다!..\"4~5선발 경쟁 후보\" 美 전망",
]


def wrap(t, size, maxw):
    width = lambda u: sum(size * (1.0 if ord(c) > 0x2E80 else 0.56) for c in u)
    out, cur = [], ""
    for word in t.split(" "):
        nxt = (cur + " " + word) if cur else word
        if cur and width(nxt) > maxw:
            out.append(cur); cur = word
        else:
            cur = nxt
    out.append(cur)
    return out


def draft_c_daum():
    W = 1440
    PAPER, INK, BLUE, MARK, LINE = "#fff9f0", "#29353c", "#1d66b8", "#ffdc74", "#eaebec"
    X = 460
    CW = W - 48 - X
    TS, TLH = 29, 40                       # 기사 제목 글자 크기, 줄 높이
    tmax = CW - 80 - 104 - 200             # 번호 동그라미·읽어 주기 버튼을 뺀 제목 폭
    rows = [wrap(t, TS, tmax) for t in DAUM_NEWS]
    row_h = [max(112, 44 + len(r) * TLH) for r in rows]
    top = 230
    y0 = top + 132
    tab_h = 78
    left_h = len(DAUM_TABS) * tab_h + 24
    right_h = 250 + sum(row_h) + 16 * len(rows) + 120
    H = y0 + max(left_h, right_h) + 60
    s = S(W, H, PAPER)
    caption(s, 40, 56, "시안 C · 다음(daum.net) 실제 수집 결과",
            "같은 구역 탭 + 형광펜 구성에 기사가 많은 포털을 넣어 본 것 (2026-12-15 다음 홈 수집 결과, 글은 원문 그대로)",
            ["이름이 같은 구역(분류·기사)이 여러 개라 탭마다 번호 범위를 붙여 구분 (공통 규칙)",
             "긴 기사 제목은 2칸 격자 대신 한 줄 전체 목록. 줄이지 않고 끝까지 보여 줌",
             "번호는 탭을 바꿔도 그대로 → '15번 눌러 줘'가 늘 같은 기사"])
    s.rect(0, top, W, 100, INK)
    s.text(48, top + 64, "daum.net · Daum · 쉬운 화면", 32, "#fff", 700)
    bx = W - 48
    for label in ["원래 화면", "읽어 주기", "가+", "가−"]:
        bw = 56 + len(label) * 25
        bx -= bw
        s.rect(bx, top + 22, bw, 56, "#3d4b53", 10)
        s.text(bx + bw / 2, top + 59, label, 23, "#fff", 700, "middle")
        bx -= 12
    # 왼쪽 구역 탭 (지금 보는 곳: 기사 13~17)
    s.rect(48, y0, 380, left_h, "#fff", 14, LINE, 2)
    sel = 3
    for i, (name, rng) in enumerate(DAUM_TABS):
        ty = y0 + 12 + i * tab_h
        if i == sel:
            s.rect(64, ty + 8, 348, tab_h - 16, MARK, 6)
        s.text(96, ty + 50, name, 27, INK, 700 if i == sel else 500)
        if rng:
            s.text(396, ty + 50, rng + "번", 22, "#5c666b", 400, "end")
        if i < len(DAUM_TABS) - 1:
            s.rect(80, ty + tab_h - 1, 316, 1, LINE)
    # 오른쪽 종이
    s.rect(X, y0, CW, right_h, "#fff", 14, LINE, 2)
    s.rect(X + 40, y0 + 36, CW - 80 - 200, 84, PAPER, 12, "#c9ced1", 2)
    s.text(X + 68, y0 + 90, "검색어를 입력해 주세요.", 26, "#6d767b")
    s.rect(X + CW - 40 - 184, y0 + 36, 184, 84, BLUE, 12)
    s.text(X + CW - 40 - 92, y0 + 89, "검색", 28, "#fff", 700, "middle")
    s.rect(X + 40, y0 + 186, 90, 26, MARK)
    s.text(X + 40, y0 + 200, "기사", 42, INK, 700)
    s.text(X + CW - 40, y0 + 200, "13~17번 · 5개", 26, "#5c666b", 400, "end")
    cy = y0 + 250
    for i, (ln, rh) in enumerate(zip(rows, row_h)):
        s.rect(X + 40, cy, CW - 80, rh, "#fff", 12, "#c9ced1", 2)
        s.circle(X + 92, cy + 56, 30, BLUE)
        s.text(X + 92, cy + 67, str(13 + i), 28, "#fff", 700, "middle")
        ty = cy + (rh - len(ln) * TLH) / 2 + TS - 2
        for k, t in enumerate(ln):
            s.text(X + 144, ty + k * TLH, t.strip(), TS, INK, 700)
        s.rect(X + CW - 40 - 196, cy + rh / 2 - 30, 172, 60, PAPER, 10, "#c9ced1", 2)
        s.text(X + CW - 40 - 110, cy + rh / 2 + 9, "▶ 읽어 주기", 22, INK, 700, "middle")
        cy += rh + 16
    s.rect(X + 40, cy + 8, 260, 72, PAPER, 12, "#c9ced1", 2)
    s.text(X + 170, cy + 55, "기사 더 보기  ⌄", 26, INK, 700, "middle")
    s.rect(X + CW - 40 - 400, cy + 8, 400, 72, BLUE, 12)
    s.text(X + CW - 40 - 200, cy + 55, "다음 구역: 바로 가기  ▶", 24, "#fff", 700, "middle")
    s.save("draft-c2-daum.svg")


# ───────────── 시안 C-3: 다음, 같은 종류 구역을 한 탭으로 합침 ─────────────
MERGED_TABS = [("분류", "16개"), ("기사", "17개"), ("금융", "5개"), ("바로 가기", "3개"),
               ("페이지 글", "6개"), ("사이트 메뉴", "28개")]
MERGED_NEWS = [  # (묶음 번호 범위, [(번호, 제목)])
    ("6~7번", [(6, "오현규, 교체 투입 9분 만에 멀티골 폭발…베식타시 3-1 승리 견인 뉴스1"),
               (7, "한화 이글스 2023 신인 드래프트, 지명 선수들의 현재는? 스탯티즈")]),
    ("13~17번", [(13 + i, t) for i, t in enumerate(DAUM_NEWS)]),
]


def draft_c_daum_merged():
    W = 1440
    PAPER, INK, BLUE, MARK, LINE = "#fff9f0", "#29353c", "#1d66b8", "#ffdc74", "#eaebec"
    X = 460
    CW = W - 48 - X
    TS, TLH = 29, 40
    tmax = CW - 80 - 104 - 200
    blocks = [(rng, [(no, wrap(t, TS, tmax)) for no, t in items]) for rng, items in MERGED_NEWS]
    rh = lambda ln: max(112, 44 + len(ln) * TLH)
    body_h = sum(56 + sum(rh(ln) + 16 for _, ln in its) for _, its in blocks)
    top, y0, tab_h = 230, 362, 96
    left_h = len(MERGED_TABS) * tab_h + 24
    right_h = 250 + body_h + 110
    H = y0 + max(left_h, right_h) + 60
    s = S(W, H, PAPER)
    caption(s, 40, 56, "시안 C · 다음, 같은 종류 구역 합치기",
            "이름이 같은 구역(분류·기사)을 한 탭으로 모음. 사이트가 이름을 단 구역(금융)은 따로 둠. 글은 원문 그대로",
            ["탭 12개 → 6개. 탭 옆에는 번호 범위 대신 개수",
             "합친 탭 안에서는 원래 묶음마다 작은 칸막이(6~7번, 13~17번…)로 나눔",
             "번호는 바꾸지 않음 → 묶음 사이에서 번호가 건너뛰는 이유를 칸막이가 알려 줌"])
    s.rect(0, top, W, 100, INK)
    s.text(48, top + 64, "daum.net · Daum · 쉬운 화면", 32, "#fff", 700)
    bx = W - 48
    for label in ["원래 화면", "읽어 주기", "가+", "가−"]:
        bw = 56 + len(label) * 25
        bx -= bw
        s.rect(bx, top + 22, bw, 56, "#3d4b53", 10)
        s.text(bx + bw / 2, top + 59, label, 23, "#fff", 700, "middle")
        bx -= 12
    s.rect(48, y0, 380, left_h, "#fff", 14, LINE, 2)
    sel = 1
    for i, (name, cnt) in enumerate(MERGED_TABS):
        ty = y0 + 12 + i * tab_h
        if i == sel:
            s.rect(64, ty + 10, 348, tab_h - 20, MARK, 6)
        s.text(96, ty + 60, name, 29, INK, 700 if i == sel else 500)
        s.text(396, ty + 60, cnt, 23, "#5c666b", 400, "end")
        if i < len(MERGED_TABS) - 1:
            s.rect(80, ty + tab_h - 1, 316, 1, LINE)
    s.rect(X, y0, CW, right_h, "#fff", 14, LINE, 2)
    s.rect(X + 40, y0 + 36, CW - 80 - 200, 84, PAPER, 12, "#c9ced1", 2)
    s.text(X + 68, y0 + 90, "검색어를 입력해 주세요.", 26, "#6d767b")
    s.rect(X + CW - 40 - 184, y0 + 36, 184, 84, BLUE, 12)
    s.text(X + CW - 40 - 92, y0 + 89, "검색", 28, "#fff", 700, "middle")
    s.rect(X + 40, y0 + 186, 90, 26, MARK)
    s.text(X + 40, y0 + 200, "기사", 42, INK, 700)
    s.text(X + CW - 40, y0 + 200, "4묶음 · 17개", 26, "#5c666b", 400, "end")
    cy = y0 + 240
    for rng, its in blocks:
        s.text(X + 40, cy + 36, rng, 24, "#5c666b", 700)
        s.rect(X + 150, cy + 27, CW - 190, 2, LINE)
        cy += 56
        for no, ln in its:
            h = rh(ln)
            s.rect(X + 40, cy, CW - 80, h, "#fff", 12, "#c9ced1", 2)
            s.circle(X + 92, cy + 56, 30, BLUE)
            s.text(X + 92, cy + 67, str(no), 28, "#fff", 700, "middle")
            ty = cy + (h - len(ln) * TLH) / 2 + TS - 2
            for k, t in enumerate(ln):
                s.text(X + 144, ty + k * TLH, t.strip(), TS, INK, 700)
            s.rect(X + CW - 40 - 196, cy + h / 2 - 30, 172, 60, PAPER, 10, "#c9ced1", 2)
            s.text(X + CW - 40 - 110, cy + h / 2 + 9, "▶ 읽어 주기", 22, INK, 700, "middle")
            cy += h + 16
    s.rect(X + 40, cy + 8, 380, 72, PAPER, 12, "#c9ced1", 2)
    s.text(X + 230, cy + 55, "기사 10개 더 보기 (26~37번)  ⌄", 24, INK, 700, "middle")
    s.rect(X + CW - 40 - 360, cy + 8, 360, 72, BLUE, 12)
    s.text(X + CW - 40 - 180, cy + 55, "다음 구역: 금융  ▶", 24, "#fff", 700, "middle")
    s.save("draft-c3-daum-merged.svg")


# ───────────── 시안 C-4: 네이버 홈 (2026-12-14 시크릿 창 캡처 기준 예상) ─────────────
NAVER_TABS = [("바로 가기", "10개"), ("로그인", "4개"), ("뉴스스탠드", "30개"), ("카테고리픽", "16개"),
              ("추천", "12개"), ("날씨", "정보"), ("사이트 메뉴", "")]
NAVER_REC = [  # (번호, 제목, 올린 곳) — 캡처에 보이는 글 그대로, 캡처에서 잘린 것은 … 표시
    (61, "아들과 함께하는 내일을 꿈꾸는 어머니", "사회복지공동모금회"),
    (62, "당일 수확, 산지 직송으로 신선함이 살아 있는 통로메인", "신상팜"),
    (63, "추워도 포기할 수 없는 가죽자켓 스타일링", "트비"),
    (64, "베스티 '연애의조건' 액괴만들기 / Making DIY Slim…", "뿌직 PPUJIG"),
    (65, "미니 빅맥 #미술 #만들기 #맥도날드 #간식 #미…", "빈이네 메이킹"),
    (66, "조선시대 사람들의 경악스러운 밥그릇 크기", "어썸코리아"),
]


def draft_c_naver():
    W = 1440
    PAPER, INK, BLUE, MARK, LINE = "#fff9f0", "#29353c", "#1d66b8", "#ffdc74", "#eaebec"
    X = 460
    CW = W - 48 - X
    TS, TLH = 29, 40
    tmax = CW - 80 - 104 - 200
    rows = [(no, wrap(t, TS, tmax), src) for no, t, src in NAVER_REC]
    rh = lambda ln: max(120, 64 + len(ln) * TLH)
    top, y0, tab_h = 230, 362, 92
    left_h = len(NAVER_TABS) * tab_h + 24
    right_h = 250 + sum(rh(ln) + 16 for _, ln, _ in rows) + 110
    H = y0 + max(left_h + 150, right_h) + 60
    s = S(W, H, PAPER)
    caption(s, 40, 56, "시안 C · 네이버 홈 (캡처 기준 예상)",
            "2026-12-14 시크릿 창 캡처를 보고 지금 규칙을 적용하면 나올 모습을 그린 것. 실제 수집 결과 아님, 번호는 예시",
            ["광고(배너·분양·쇼핑 추천 AD) 7개는 숨김. 날씨처럼 버튼이 아닌 상자는 '정보' 탭",
             "맨 위 서비스 아이콘 줄(메일·카페·뉴스…)은 지금 규칙이면 '사이트 메뉴'로 감 → '바로 가기' 탭으로 꺼내는 규칙이 필요",
             "추천 글은 제목 아래에 올린 곳을 작게. 캡처에서 잘린 제목은 … (실제 수집에서는 전체 제목)"])
    s.rect(0, top, W, 100, INK)
    s.text(48, top + 64, "naver.com · NAVER · 쉬운 화면", 32, "#fff", 700)
    bx = W - 48
    for label in ["원래 화면", "읽어 주기", "가+", "가−"]:
        bw = 56 + len(label) * 25
        bx -= bw
        s.rect(bx, top + 22, bw, 56, "#3d4b53", 10)
        s.text(bx + bw / 2, top + 59, label, 23, "#fff", 700, "middle")
        bx -= 12
    s.rect(48, y0, 380, left_h, "#fff", 14, LINE, 2)
    sel = 4
    for i, (name, cnt) in enumerate(NAVER_TABS):
        ty = y0 + 12 + i * tab_h
        if i == sel:
            s.rect(64, ty + 10, 348, tab_h - 20, MARK, 6)
        s.text(96, ty + 58, name, 29, INK, 700 if i == sel else 500)
        s.text(396, ty + 58, cnt, 23, "#5c666b", 400, "end")
        if i < len(NAVER_TABS) - 1:
            s.rect(80, ty + tab_h - 1, 316, 1, LINE)
    hy = y0 + left_h + 24
    s.rect(48, hy, 380, 96, PAPER, 14, "#c9ced1", 2)
    s.text(76, hy + 42, "광고 7개는 숨겼어요", 24, INK, 700)
    s.text(76, hy + 76, "숨긴 것 보기  ⌄", 22, "#1d66b8", 700)
    s.rect(X, y0, CW, right_h, "#fff", 14, LINE, 2)
    s.rect(X + 40, y0 + 36, CW - 80 - 200, 84, PAPER, 12, "#c9ced1", 2)
    s.text(X + 68, y0 + 90, "검색어를 입력해 주세요.", 26, "#6d767b")
    s.rect(X + CW - 40 - 184, y0 + 36, 184, 84, BLUE, 12)
    s.text(X + CW - 40 - 92, y0 + 89, "검색", 28, "#fff", 700, "middle")
    s.rect(X + 40, y0 + 186, 90, 26, MARK)
    s.text(X + 40, y0 + 200, "추천", 42, INK, 700)
    s.text(X + CW - 40, y0 + 200, "61~72번 · 12개", 26, "#5c666b", 400, "end")
    cy = y0 + 250
    for no, ln, src in rows:
        h = rh(ln)
        s.rect(X + 40, cy, CW - 80, h, "#fff", 12, "#c9ced1", 2)
        s.circle(X + 92, cy + 58, 30, BLUE)
        s.text(X + 92, cy + 69, str(no), 28, "#fff", 700, "middle")
        ty = cy + 50
        for k, t in enumerate(ln):
            s.text(X + 144, ty + k * TLH, t.strip(), TS, INK, 700)
        s.text(X + 144, ty + len(ln) * TLH + 4, src, 22, "#5c666b", 400)
        s.rect(X + CW - 40 - 196, cy + h / 2 - 30, 172, 60, PAPER, 10, "#c9ced1", 2)
        s.text(X + CW - 40 - 110, cy + h / 2 + 9, "▶ 읽어 주기", 22, INK, 700, "middle")
        cy += h + 16
    s.rect(X + 40, cy + 8, 300, 72, PAPER, 12, "#c9ced1", 2)
    s.text(X + 190, cy + 55, "6개 더 보기 (67~72번)  ⌄", 24, INK, 700, "middle")
    s.rect(X + CW - 40 - 360, cy + 8, 360, 72, BLUE, 12)
    s.text(X + CW - 40 - 180, cy + 55, "다음 구역: 날씨  ▶", 24, "#fff", 700, "middle")
    s.save("draft-c4-naver.svg")


draft_a(); draft_b(); draft_c(); draft_c_daum(); draft_c_daum_merged(); draft_c_naver()
print("ok")
