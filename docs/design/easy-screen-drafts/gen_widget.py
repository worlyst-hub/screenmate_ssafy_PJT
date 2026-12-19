# 관심사 위젯 화면 시안 (PC), 다음(daum.net)
# 데이터: 2026-12-15 Claude in Chrome으로 다음 첫 화면 '오늘의 소식'(뉴스·스포츠 탭)에서 수집한 글,
#         날씨·증권·실시간·로그인은 사용자 캡처 기준. 기사 사진은 자리만 표시(저작권).
# 오른쪽 열 순서(사용자 결정): 로그인 → 실시간 → 날씨 → 증권
# 사용: python gen_widget.py <출력 폴더>
import os, sys
from xml.sax.saxutils import escape

OUT = sys.argv[1] if len(sys.argv) > 1 else "."
FONT = "Noto Sans KR, Malgun Gothic, sans-serif"
PAGE, CARD, INK, SUB, LINE = "#f2f4f7", "#ffffff", "#1f2328", "#4f5660", "#e3e6eb"
YEL, BLUE, RED, GREEN = "#fee500", "#1466d6", "#d63a22", "#0b7a3e"
TAB_ON = "#e6f0ff"
W = 1440


def tw(t, size):
    return sum(size * (1.0 if ord(c) > 0x2E80 else 0.56) for c in t)


def wrap(t, size, maxw):
    out, cur = [], ""
    for word in t.split(" "):
        nxt = (cur + " " + word) if cur else word
        if cur and tw(nxt, size) > maxw:
            out.append(cur); cur = word
        else:
            cur = nxt
    out.append(cur)
    return out


class S:
    def __init__(self):
        self.p = []

    def rect(self, x, y, w, h, fill, r=0, stroke=None, sw=1.5):
        s = f' stroke="{stroke}" stroke-width="{sw}"' if stroke else ""
        self.p.append(f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="{r}" fill="{fill}"{s}/>')

    def text(self, x, y, t, size=20, fill=INK, weight=400, anchor="start"):
        self.p.append(f'<text x="{x}" y="{y}" font-family="{FONT}" font-size="{size}" font-weight="{weight}" '
                      f'fill="{fill}" text-anchor="{anchor}">{escape(t)}</text>')

    def num(self, x, y, n, r=17):
        self.p.append(f'<circle cx="{x}" cy="{y}" r="{r}" fill="{YEL}" stroke="{INK}" stroke-width="1.5"/>')
        self.text(x, y + 7, str(n), 18, INK, 700, "middle")

    def raw(self, s):
        self.p.append(s)

    def svg(self, h):
        return (f'<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{h}" viewBox="0 0 {W} {h}">'
                + f'<rect width="{W}" height="{h}" fill="{PAGE}"/>' + "".join(self.p) + "</svg>")


def cloud(s, x, y):
    s.raw(f'<g fill="#b9c3cf"><circle cx="{x+22}" cy="{y+28}" r="18"/><circle cx="{x+44}" cy="{y+20}" r="22"/>'
          f'<circle cx="{x+64}" cy="{y+32}" r="15"/><rect x="{x+6}" y="{y+30}" width="72" height="18" rx="9"/></g>')


def photo(s, x, y, w, h, label="사진"):
    s.rect(x, y, w, h, "#d5dae1", 10)
    s.text(x + w / 2, y + h / 2 + 7, label, 18, SUB, 500, "middle")


def frame(s, interest):
    # 상단 막대 (사이트 진한 색)
    s.rect(0, 0, W, 72, "#2c2e33")
    s.text(32, 46, "ScreenMate", 24, "#ffffff", 800)
    s.text(196, 46, "www.daum.net", 20, "#dfe3e8")
    x = W - 32
    for label in ["원래 화면", "읽어 주기", "가+", "가−"]:
        w = tw(label, 20) + 36
        x -= w
        s.rect(x, 12, w, 48, "#3d4047", 10, "#8b9099")
        s.text(x + w / 2, 43, label, 20, "#ffffff", 600, "middle")
        x -= 10
    # 검색 + 관심사
    s.rect(32, 96, 900, 64, CARD, 14, INK, 2)
    s.num(66, 128, 1)
    s.text(96, 136, "검색어를 말하거나 입력하세요", 22, SUB)
    s.rect(808, 104, 116, 48, YEL, 10, INK, 1.5)
    s.text(866, 136, "검색", 22, INK, 700, "middle")
    s.rect(956, 96, 452, 64, CARD, 14, LINE)
    s.text(980, 126, "내 관심사", 20, SUB, 500)
    s.text(980, 150, interest, 22, INK, 700)
    s.text(1388, 140, "설정에서 바꾸기", 20, BLUE, 600, "end")


def news_widget(s, y0, sel, items, games=None, pager=("뉴스", 17)):
    x0, w = 32, 900
    tabs = ["뉴스", "스포츠", "연예", "경제", "많이 본"]
    # 높이는 나중에 계산
    start = len(s.p)
    body = S()
    body.text(x0 + 28, y0 + 52, "오늘의 소식", 28, INK, 800)
    tx, n = x0 + 220, 2
    for t in tabs:
        tw_ = tw(t, 20) + 64
        on = t == sel
        body.rect(tx, y0 + 22, tw_, 48, TAB_ON if on else CARD, 24, BLUE if on else "#c9ced6", 2 if on else 1.5)
        body.num(tx + 22, y0 + 46, n, 13)
        body.raw(f'<text x="{tx + 42}" y="{y0 + 53}" font-family="{FONT}" font-size="20" '
                 f'font-weight="{700 if on else 500}" fill="{BLUE if on else INK}">{escape(t)}</text>')
        tx += tw_ + 10
        n += 1
    y = y0 + 96
    if games:
        body.rect(x0 + 24, y, w - 48, 44 + 46 * len(games), "#f7f8fa", 12, LINE)
        body.text(x0 + 44, y + 32, "오늘 경기 · 19:00", 20, SUB, 700)
        gy = y + 76
        for g in games:
            body.text(x0 + 44, gy, g[0], 20, SUB, 500)
            body.text(x0 + 200, gy, g[1], 22, INK, 700)
            body.text(x0 + 470, gy, "vs", 20, SUB, 500, "middle")
            body.text(x0 + 520, gy, g[2], 22, INK, 700)
            body.text(x0 + w - 44, gy, "경기 전", 20, SUB, 500, "end")
            gy += 46
        y += 44 + 46 * len(games) + 20
    for it in items:
        title, src, kind = it
        has_photo = kind in ("photo", "video")
        tx0 = x0 + 84 + (196 if has_photo else 0)
        lines = wrap(title, 22, x0 + w - 28 - tx0)
        h = max(124 if has_photo else 0, 22 + 34 * len(lines) + (34 if src else 0))
        body.num(x0 + 44, y + 30, n, 15)
        if has_photo:
            photo(body, x0 + 72, y + 6, 180, 112, "영상" if kind == "video" else "사진")
        ty = y + 32
        for ln in lines:
            body.text(tx0, ty, ln, 22, INK, 600)
            ty += 34
        if src:
            body.text(tx0, ty, src, 20, SUB)
        body.raw(f'<line x1="{x0 + 24}" y1="{y + h + 10}" x2="{x0 + w - 24}" y2="{y + h + 10}" stroke="{LINE}"/>')
        y += h + 22
        n += 1
    # 넘김
    y += 6
    body.rect(x0 + 160, y, 170, 52, CARD, 12, INK, 1.5)
    body.num(x0 + 186, y + 26, n, 15)
    body.text(x0 + 262, y + 34, "◀ 이전", 20, INK, 600, "middle")
    body.text(x0 + w / 2, y + 34, f"{pager[0]} 1 / {pager[1]}", 22, INK, 700, "middle")
    body.rect(x0 + w - 330, y, 170, 52, CARD, 12, INK, 1.5)
    body.num(x0 + w - 304, y + 26, n + 1, 15)
    body.text(x0 + w - 228, y + 34, "다음 ▶", 20, INK, 600, "middle")
    y += 52 + 28
    s.rect(x0, y0, w, y - y0, CARD, 18, LINE)
    s.p.extend(body.p)
    return y, n + 2


def right_column(s, y0, n):
    x0, w = 956, 452
    y = y0
    # 1. 로그인
    s.rect(x0, y, w, 156, CARD, 18, LINE)
    s.num(x0 + 34, y + 54, n)
    s.rect(x0 + 60, y + 24, w - 84, 60, YEL, 12, INK, 1.5)
    s.text(x0 + 60 + (w - 84) / 2, y + 62, "카카오계정으로 로그인", 22, INK, 700, "middle")
    s.num(x0 + 34, y + 122, n + 1)
    s.rect(x0 + 60, y + 100, 150, 44, CARD, 10, INK, 1.5)
    s.text(x0 + 135, y + 129, "회원가입", 20, INK, 600, "middle")
    y += 156 + 18
    n += 2
    # 2. 실시간
    s.rect(x0, y, w, 108, CARD, 18, LINE)
    s.text(x0 + 24, y + 40, "실시간 트렌드", 20, SUB, 700)
    s.num(x0 + 34, y + 76, n)
    s.rect(x0 + 60, y + 56, 64, 36, TAB_ON, 18)
    s.text(x0 + 92, y + 81, "9위", 20, BLUE, 700, "middle")
    s.text(x0 + 138, y + 82, "조희대 탄핵소추", 22, INK, 700)
    s.text(x0 + w - 24, y + 82, "다음 순위 ▶", 20, BLUE, 600, "end")
    y += 108 + 18
    n += 1
    # 3. 날씨
    s.rect(x0, y, w, 156, CARD, 18, LINE)
    cloud(s, x0 + 24, y + 30)
    s.text(x0 + 124, y + 58, "흐림", 26, INK, 800)
    s.text(x0 + 24, y + 132, "미세먼지", 20, SUB)
    s.text(x0 + 114, y + 132, "보통", 20, GREEN, 700)
    s.text(x0 + 168, y + 132, "· 초미세먼지", 20, SUB)
    s.text(x0 + 296, y + 132, "좋음", 20, BLUE, 700)
    s.text(x0 + w - 24, y + 62, "8°C", 40, INK, 800, "end")
    s.text(x0 + w - 24, y + 96, "최고 6° / 최저 3°", 20, SUB, 400, "end")
    y += 156 + 18
    # 4. 증권
    rows = [("코스피", "4,993.61", "▼ 2.68%", BLUE), ("코스닥", "740.61", "▲ 0.88%", RED),
            ("코스피200", "763.16", "▼ 2.83%", BLUE)]
    s.rect(x0, y, w, 76 + 64 * len(rows), CARD, 18, LINE)
    s.num(x0 + 34, y + 38, n)
    s.text(x0 + 60, y + 46, "증권", 24, INK, 800)
    s.text(x0 + w - 24, y + 46, "금융 홈 ▶", 20, BLUE, 600, "end")
    ry = y + 98
    for name, val, chg, col in rows:
        s.raw(f'<line x1="{x0 + 24}" y1="{ry - 36}" x2="{x0 + w - 24}" y2="{ry - 36}" stroke="{LINE}"/>')
        s.text(x0 + 24, ry, name, 22, INK, 600)
        s.text(x0 + 290, ry, val, 24, INK, 800, "end")
        s.rect(x0 + 310, ry - 26, 118, 36, "#e8effe" if col == BLUE else "#ffe9e5", 10)
        s.text(x0 + 369, ry - 1, chg, 20, col, 700, "middle")
        ry += 64
    y += 76 + 64 * len(rows)
    return y, n + 1


def others(s, y, n):
    s.rect(32, y, W - 64, 76, CARD, 18, LINE)
    s.num(66, y + 38, n)
    s.text(96, y + 46, "다른 것도 보기 ▼", 22, INK, 700)
    s.text(300, y + 46, "쇼핑 · 카페 · 지도 · 메일 · 연예 · 사이트 메뉴", 20, SUB)
    s.text(W - 56, y + 46, "광고 9개, 화면 도구 10개는 숨겼어요", 20, SUB, 400, "end")
    return y + 76


def caption(s, y, lines):
    for ln in lines:
        s.text(32, y, ln, 18, SUB)
        y += 28
    return y


NEWS = [
    ("원광보건전문대 졸업생들의 한준호 취임 축하 현수막, 정말 걸렸을까", "주간경향", "photo"),
    ("\"의회가 판사 탄핵하고 파면까지 다 한다\" 따져 보니 [사실은]", "SBS", "photo"),
    ("“G20 얼마나 관심 없으면”…후줄근한 반팔·청바지 입고 온 외무장관 화제", "헤럴드경제", "photo"),
    ("18차례 연속 완판된 조폐공사 ‘돈명태’…1.5배 커져 돌아왔다[포토타임]", "중앙일보", "photo"),
    ("청담동 아파트 앞 배달기사 분신 소동…\"주차장 개방\" 피켓", "", "text"),
    ("MBC 앵커 \"한준호, 반박못한 것 많아\" 김어준 \"2라운드 시작될 수도\"", "", "text"),
]
SPORTS = [
    ("야구선수가 되고 처음으로 끝내기를 쳤다", "야덕이 · 00:39", "video"),
    ("오현규 2경기 연속 멀티골 폭발!!!!", "스포츠스기자 · 00:22", "video"),
    ("\"많이 부끄럽고 죄송하다\" 기내 플래시 논란, 'MVP' 이동경이 맞았다...장문의 사과문 게시 \"주의나 제지받은 적은 없었다\"", "", "text"),
    ("홍창기 떠나보낸 LG, 보상선수로 함덕주 빈자리 메울까", "", "text"),
    ("\"돌파구 되겠다\" 일본 모리야스, 유럽서 아시아 축구 새 이정표 세우나", "", "text"),
]
GAMES = [("남자배구", "현대캐피탈", "우리카드"), ("여자배구", "한국도로공사", "현대건설"), ("KBL", "서울 SK", "수원 KT")]


def build(name, interest, sel, items, games, note):
    s = S()
    frame(s, interest)
    ly, n = news_widget(s, 184, sel, items, games, (sel, 17))
    ry, n = right_column(s, 184, n)
    y = max(ly, ry) + 20
    y = others(s, y, n) + 36
    y = caption(s, y, note) + 10
    with open(os.path.join(OUT, name), "w", encoding="utf-8") as f:
        f.write(s.svg(y))
    print(name, y)


if __name__ == "__main__":
    COMMON = ["· 오른쪽 열 순서(사용자 결정): 로그인 → 실시간 → 날씨 → 증권. 날씨의 동네 이름은 개인정보라 뺐어요",
              "· 기사 제목은 원문 그대로(자르지 않고 줄바꿈). 기사 사진은 시안에서는 자리만 표시, 실제 화면은 사이트 사진을 씀",
              "· 번호는 음성용으로 작게 붙임(화면마다 1번부터). 누르면 실제 사이트 버튼을 누름(T-10 실행기)"]
    build("draft-e1-widget-news.svg", "뉴스 · 날씨 · 증권", "뉴스", NEWS, None,
          ["관심사 '뉴스'인 분: '오늘의 소식'이 뉴스 탭으로 열려요"] + COMMON)
    build("draft-e2-widget-sports.svg", "스포츠 · 날씨", "스포츠", SPORTS, GAMES,
          ["관심사 '스포츠'인 분: 같은 위젯이 스포츠 탭으로 열리고 오늘 경기 표가 맨 위에 와요"] + COMMON)
