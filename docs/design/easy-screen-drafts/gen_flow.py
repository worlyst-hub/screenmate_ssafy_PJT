# 2단계 쉬운 화면 시안 (첫 화면 → 상세 화면), 다음(daum.net)
# 데이터: 2026-12-15 Claude in Chrome으로 다음 첫 화면에서 수집한 색·아이콘·글
# 사용: python gen_flow.py <출력 폴더> <아이콘 폴더>
import base64, os, sys
from xml.sax.saxutils import escape

OUT, ICONS = sys.argv[1], sys.argv[2]
FONT = "Noto Sans KR, Malgun Gothic, sans-serif"

# 사이트 색 조합 (면적 순으로 수집 → 대비 4.5:1이 안 되는 색은 밝기만 낮춤)
PAGE = "#f2f4f7"      # 바탕 (사이트 2위 면적)
CARD = "#ffffff"      # 카드 (사이트 1위 면적)
INK = "#2c2e33"       # 글자·상단 막대 (사이트 진한 회색)
YEL = "#fee500"       # 카카오 노랑 (번호 동그라미·강조)
BLUE = "#1466d6"      # 사이트 파랑 #1e84ff → 대비 맞춤
RED = "#d63a22"       # 사이트 빨강 #ff4e33 → 대비 맞춤
LINE = "#e3e6eb"
SUB = "#5b6068"
TINTS = ["#e8effe", "#ffe9e5", "#e3f0ff", "#eceeff", "#ffecee", "#fff2e5", "#f2eaff"]  # 사이트 16% 옅은 색


def icon(name):
    with open(os.path.join(ICONS, name + ".png"), "rb") as f:
        return "data:image/png;base64," + base64.b64encode(f.read()).decode()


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
    def __init__(self, w, h):
        self.w, self.h, self.p = w, h, []
        self.rect(0, 0, w, h, PAGE)

    def rect(self, x, y, w, h, fill, r=0, stroke=None, sw=2):
        s = f' stroke="{stroke}" stroke-width="{sw}"' if stroke else ''
        self.p.append(f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="{r}" fill="{fill}"{s}/>')

    def circle(self, cx, cy, r, fill, stroke=None):
        s = f' stroke="{stroke}" stroke-width="2"' if stroke else ''
        self.p.append(f'<circle cx="{cx}" cy="{cy}" r="{r}" fill="{fill}"{s}/>')

    def text(self, x, y, t, size, fill=INK, weight=400, anchor="start"):
        self.p.append(f'<text x="{x}" y="{y}" font-family="{FONT}" font-size="{size}" '
                      f'font-weight="{weight}" fill="{fill}" text-anchor="{anchor}">{escape(t)}</text>')

    def image(self, x, y, s, href):
        self.p.append(f'<image x="{x}" y="{y}" width="{s}" height="{s}" href="{href}"/>')

    def num(self, cx, cy, n, r=22):
        self.circle(cx, cy, r, YEL, INK)
        self.text(cx, cy + 8, str(n), 22, INK, 800, "middle")

    def save(self, name):
        with open(os.path.join(OUT, name), "w", encoding="utf-8") as f:
            f.write(f'<svg xmlns="http://www.w3.org/2000/svg" width="{self.w}" height="{self.h}" '
                    f'viewBox="0 0 {self.w} {self.h}">' + "".join(self.p) + "</svg>")


W, X, CW = 1080, 76, 874          # 전체 폭, 내용 시작, 내용 폭 (오른쪽 130px는 메뉴 자리)


def top_bar(s, sub):
    s.rect(0, 0, W, 72, INK)
    s.text(30, 45, "ScreenMate 쉬운 화면", 22, "#fff", 700)
    s.text(272, 45, "· " + sub, 16, "#c9ccd1")
    x = W - 24
    for label in ["원래 화면 (Alt+S)", "읽어 주기", "가+", "가−"]:
        w = tw(label, 16) + 34
        x -= w
        s.rect(x, 16, w, 40, INK, 8, "#ffffff")
        s.text(x + w / 2, 42, label, 16, "#fff", 700, "middle")
        x -= 10


def menu_slot(s):
    s.rect(978, 92, 84, 346, CARD, 10, LINE)
    for i, t in enumerate(["말하기", "요약 듣기", "번호만", "폰 연결", "설정"]):
        y = 102 + i * 63
        s.rect(988, y, 64, 54, PAGE, 8)
        s.text(1020, y + 22, "①②③④⑤"[i], 14, INK, 700, "middle")
        s.text(1020, y + 43, t, 13, INK, 700, "middle")
    s.text(1020, 428, "메뉴 자리", 11, SUB, 400, "middle")


def caption(s, y, lines):
    lines = [w for ln in lines for w in wrap(ln, 14, CW - 30)]
    h = 22 + len(lines) * 22
    s.rect(X, y, CW, h, "#fff8c4", 8)
    for i, ln in enumerate(lines):
        s.text(X + 14, y + 26 + i * 22, ln, 14, "#4a4300")
    return y + h


# ---------------------------------------------------------------- 1. 첫 화면
def first_screen():
    s = S(W, 2000)
    top_bar(s, "Daum 첫 화면")
    menu_slot(s)
    y = 96

    # 한눈에 보기
    s.rect(X, y, CW, 128, CARD, 12, LINE)
    s.rect(X, y, 8, 128, YEL, 0)
    s.text(X + 28, y + 38, "한눈에 보기 (AI 요약)", 20, INK, 700)
    s.rect(X + CW - 140, y + 16, 120, 38, INK, 8)
    s.text(X + CW - 80, y + 42, "▶ 읽어 주기", 16, "#fff", 700, "middle")
    for i, ln in enumerate(["다음 첫 화면이에요. 메일·카페·지도 같은 서비스로 바로 갈 수 있고,",
                            "오늘의 소식, 쇼핑, 실시간 트렌드를 골라 볼 수 있어요."]):
        s.text(X + 28, y + 76 + i * 30, ln, 20, INK)
    y += 128 + 22

    # 검색
    s.rect(X, y, CW - 150, 64, CARD, 12, INK)
    s.text(X + 22, y + 40, "무엇을 찾을까요? (말로 해도 돼요)", 20, "#767a82")
    s.rect(X + CW - 136, y, 136, 64, YEL, 12, INK)
    s.num(X + CW - 100, y + 32, 1)
    s.text(X + CW - 48, y + 40, "검색", 22, INK, 800, "middle")
    y += 64 + 62

    # 지금 정보 (버튼 없는 정보 구역은 바로 보여 줌)
    s.text(X, y, "지금 정보", 24, INK, 800)
    y += 20
    hw = (CW - 18) / 2
    s.rect(X, y, hw, 140, CARD, 12, LINE)
    s.image(X + 22, y + 22, 48, icon("weather"))
    s.text(X + 86, y + 56, "7.8°", 36, INK, 800)
    s.text(X + 176, y + 56, "흐림", 26, INK, 700)
    s.text(X + 22, y + 112, "최고 6° / 최저 3° · 미세먼지 보통 · 초미세 좋음", 17, SUB)
    fx = X + hw + 18
    s.rect(fx, y, hw, 140, CARD, 12, LINE)
    s.image(fx + 22, y + 22, 48, icon("stock"))
    s.text(fx + 86, y + 56, "증시", 26, INK, 700)
    for i, (n, v, c) in enumerate([("코스피", "4,929.46", "▼3.93%"), ("코스닥", "722.45", "▼1.60%"),
                                   ("코스피200", "753.48", "▼4.07%")]):
        cx = fx + 22 + i * (hw - 30) / 3
        s.text(cx, y + 88, n, 15, SUB)
        s.text(cx, y + 110, v, 18, INK, 700)
        s.text(cx, y + 130, c, 15, BLUE, 700)
    y += 140 + 62

    # 바로 가기 (사이트 아이콘 그대로)
    s.text(X, y, "바로 가기", 24, INK, 800)
    s.text(X + 112, y, "누르면 그 서비스로 바로 가요", 16, SUB)
    y += 20
    svc = [("지도", "map"), ("금융", "stock"), ("메일", "mail"), ("스포츠", "sports"),
           ("날씨", "weather"), ("커뮤니티", "community"), ("카페", "cafe")]
    bw, bh = (CW - 3 * 14) / 4, 72
    for i, (t, ic) in enumerate(svc):
        bx, by = X + (i % 4) * (bw + 14), y + (i // 4) * (bh + 14)
        s.rect(bx, by, bw, bh, CARD, 12, INK)
        s.num(bx + 34, by + 36, i + 2)
        s.image(bx + 66, by + 18, 36, icon(ic))
        s.text(bx + 112, by + 44, t, 21, INK, 700)
    y += 2 * bh + 14 + 62

    # 골라 보기 (누르면 상세 화면)
    s.text(X, y, "골라 보기", 24, INK, 800)
    s.text(X + 112, y, "누르면 그 부분만 크게 보여 줘요", 16, SUB)
    y += 20
    cats = [("오늘의 소식", "뉴스 · 스포츠 · 연예 · 경제 · 많이 본", "기사 17개", 0),
            ("쇼핑", "디지털/가전 · 생활/건강 …", "상품 12개", 1),
            ("실시간 트렌드", "모두의 AI · 1인 가구 …", "검색어 10개", 2),
            ("카페·스토리", "제발 컴포즈 먹지마 …", "글 8개", 3),
            ("분야별 기사", "뉴스 · 연예 · 스포츠", "기사 30개", 4),
            ("사이트 메뉴", "전체 서비스, 고객센터, 약관 …", "28개", 6)]
    cw2, ch = (CW - 18) / 2, 116
    for i, (t, d, cnt, tint) in enumerate(cats):
        bx, by = X + (i % 2) * (cw2 + 18), y + (i // 2) * (ch + 16)
        sel = i == 0
        s.rect(bx, by, cw2, ch, CARD, 14, INK, 3 if sel else 2)
        s.rect(bx + 2, by + 2, 92, ch - 4, TINTS[tint], 12)
        s.num(bx + 48, by + ch / 2, 9 + i, 26)
        s.text(bx + 112, by + 46, t, 23, INK, 800)
        s.text(bx + 112, by + 80, d, 16, SUB)
        s.rect(bx + cw2 - 118, by + 26, 100, 32, PAGE, 16)
        s.text(bx + cw2 - 68, by + 48, cnt, 15, INK, 700, "middle")
        s.text(bx + cw2 - 30, by + 88, "▶", 18, INK, 700, "middle")
    s.text(X + 2, y + 3 * (ch + 16) + 12, "9번(오늘의 소식)을 누르면 → 상세 화면", 15, BLUE, 700)
    y += 3 * (ch + 16) + 76

    # 로그인 (사이트 노랑 버튼 그대로)
    s.text(X, y, "내 계정", 24, INK, 800)
    y += 20
    s.rect(X, y, 420, 66, YEL, 12, INK)
    s.circle(X + 34, y + 33, 22, CARD, INK)
    s.text(X + 34, y + 41, "15", 20, INK, 800, "middle")
    s.text(X + 70, y + 42, "카카오계정으로 로그인", 21, INK, 800)
    s.rect(X + 436, y, 200, 66, CARD, 12, INK)
    s.num(X + 470, y + 33, 16)
    s.text(X + 502, y + 42, "회원가입", 21, INK, 700)
    y += 66 + 28

    # 숨긴 것
    s.rect(X, y, CW, 54, "#e9ecf0", 10)
    s.text(X + 18, y + 34, "광고 3개, 넘겨 보는 배너 2개는 숨겼어요", 17, SUB)
    s.rect(X + CW - 130, y + 10, 116, 34, CARD, 8, "#9aa0a8")
    s.text(X + CW - 72, y + 33, "숨긴 것 보기", 15, INK, 700, "middle")
    y += 54 + 22

    y = caption(s, y, [
        "색: 사이트에서 면적이 큰 색 순서로 수집 → 회색 바탕 #f2f4f7 · 흰 카드 · 진한 회색 #2c2e33 · 카카오 노랑 #fee500. 파랑·빨강은 대비 4.5:1에 맞춰 밝기만 낮춤",
        "아이콘: 사이트 서비스 아이콘(지도·금융·메일·스포츠·날씨·커뮤니티·카페)을 그대로 씀. 아이콘이 없는 구역은 옅은 사이트 색 칸 + 번호",
        "번호: 화면마다 1번부터 (ATM 방식). 실제 클릭은 data-sm-id로 연결. 구역 안 개수(기사 17개 등)는 예시",
        "정보 구역(날씨·증시)은 버튼이 아니라서 첫 화면에 바로 펼침. 위치 이름은 개인정보라 빼고 보여 줌",
    ])
    s.h = y + 30
    s.p[0] = f'<rect x="0" y="0" width="{W}" height="{s.h}" rx="0" fill="{PAGE}"/>'
    s.save("draft-d1-daum-home.svg")


# ---------------------------------------------------------------- 2. 상세 화면
NEWS = [
    "김연아·손연재 이어 세 번째 주인공 될까..안세영, 3년 만에 인기 5.6배 껑충",
    "'어쩌나' LG 4년 '65억' 대형 투자→통합우승 '2회'→다년 계약 거절로 '무관심 FA?'...포수 '세대교체' 여파, 장기전 가능성도",
    "일본 축구 역사상 최초! '명장' 모리야스, 유럽 1부리그 감독 부임 임박..日 대흥분 \"오랜 염원 이뤄진다\"",
    "'또 아시아 최초 역사' 조명우, 2년 연속 월드컵 시즌 챔피언 등극",
    "이정후도 멕시코 리그로? \"뛸 곳이 없다면 떠나라\" 다저스 리빙레전드의 '묘안', 직장폐쇄 메이저리거 모시기 플랜 돌입",
    "홍창기 떠나보낸 LG, 보상선수로 함덕주 빈자리 메울까",
]
GAMES = [("여자배구", "한국도로공사", "현대건설", "19:00 시작"), ("KBL", "서울 SK", "수원 KT", "19:00 시작"),
         ("NBA", "뉴올리언스 55", "57 LA레이커스", "2쿼터 문자중계"), ("남자배구", "현대캐피탈", "우리카드", "19:00 시작")]


def detail_screen():
    s = S(W, 2000)
    top_bar(s, "Daum · 오늘의 소식")
    menu_slot(s)
    y = 96

    # 돌아가기 + 제목
    s.rect(X, y, 200, 60, CARD, 12, INK)
    s.circle(X + 32, y + 30, 20, CARD, INK)
    s.text(X + 32, y + 38, "0", 20, INK, 800, "middle")
    s.text(X + 62, y + 39, "◀ 처음으로", 20, INK, 700)
    s.text(X + 230, y + 42, "오늘의 소식", 30, INK, 800)
    y += 60 + 26

    # 사이트의 작은 탭 그대로 (뉴스·스포츠·연예·경제·많이 본)
    x = X
    for i, t in enumerate(["뉴스", "스포츠", "연예", "경제", "많이 본"]):
        w = tw(t, 20) + 76
        sel = t == "스포츠"
        s.rect(x, y, w, 56, INK if sel else CARD, 28, INK)
        s.circle(x + 28, y + 28, 17, YEL if sel else PAGE, INK)
        s.text(x + 28, y + 35, str(i + 1), 18, INK, 800, "middle")
        s.text(x + 54, y + 36, t, 20, "#fff" if sel else INK, 700)
        x += w + 10
    s.text(x + 8, y + 36, "← 사이트 탭 그대로", 15, SUB)
    y += 56 + 26

    # 경기 정보 (정보 구역)
    s.rect(X, y, CW, 64 + len(GAMES) * 44, CARD, 12, LINE)
    s.image(X + 20, y + 14, 30, icon("sports"))
    s.text(X + 60, y + 38, "오늘 경기", 20, INK, 800)
    for i, (lg, a, b, st) in enumerate(GAMES):
        gy = y + 76 + i * 44
        s.text(X + 24, gy, lg, 17, SUB, 700)
        s.text(X + 140, gy, a, 19, INK, 700)
        s.text(X + 330, gy, ":", 19, SUB, 700, "middle")
        s.text(X + 350, gy, b, 19, INK, 700)
        s.text(X + CW - 24, gy, st, 16, RED if "중계" in st else SUB, 700, "end")
    y += 64 + len(GAMES) * 44 + 62

    # 기사 목록 (제목은 원문 그대로)
    s.text(X, y, "기사", 24, INK, 800)
    s.text(X + 60, y, "제목은 사이트 글 그대로 보여 줘요", 16, SUB)
    y += 20
    for i, t in enumerate(NEWS):
        ls = wrap(t, 22, CW - 260)
        h = max(84, 30 + len(ls) * 32)
        s.rect(X, y, CW, h, CARD, 12, INK)
        s.num(X + 38, y + h / 2, 6 + i, 24)
        for j, ln in enumerate(ls):
            s.text(X + 78, y + h / 2 - (len(ls) - 1) * 16 + 8 + j * 32, ln, 22, INK, 700)
        s.rect(X + CW - 150, y + h / 2 - 22, 132, 44, PAGE, 22)
        s.text(X + CW - 84, y + h / 2 + 7, "▶ 읽어 주기", 16, INK, 700, "middle")
        y += h + 12
    y += 10

    # 아래 버튼
    s.rect(X, y, CW, 64, CARD, 12, INK)
    s.text(X + CW / 2, y + 41, "기사 11개 더 보기 (12~22번)", 21, INK, 700, "middle")
    y += 64 + 14
    hw = (CW - 14) / 2
    s.rect(X, y, hw, 72, CARD, 12, INK)
    s.text(X + hw / 2, y + 45, "0  ◀ 처음으로", 22, INK, 800, "middle")
    s.rect(X + hw + 14, y, hw, 72, INK, 12)
    s.text(X + hw + 14 + hw / 2, y + 45, "다음: 쇼핑  ▶", 22, YEL, 800, "middle")
    y += 72 + 28

    y = caption(s, y, [
        "첫 화면에서 9번(오늘의 소식)을 누르면 나오는 화면. 번호는 이 화면 안에서 다시 1번부터, 0번은 항상 '처음으로'",
        "사이트가 가진 작은 탭(뉴스·스포츠…)은 1~5번 버튼으로 그대로 두고, 누르면 실제 사이트 탭을 눌러 내용이 바뀜",
        "점수·시간처럼 버튼이 아닌 정보는 '오늘 경기' 표로 묶고, 기사 제목은 줄이거나 다듬지 않고 줄바꿈만 함",
    ])
    s.h = y + 30
    s.p[0] = f'<rect x="0" y="0" width="{W}" height="{s.h}" rx="0" fill="{PAGE}"/>'
    s.save("draft-d2-daum-detail.svg")


first_screen()
detail_screen()
