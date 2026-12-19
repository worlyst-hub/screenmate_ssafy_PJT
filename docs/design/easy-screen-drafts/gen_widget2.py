# 관심사 위젯 화면 시안 2종 (PC), 다음(daum.net)
#  f1: 사용자가 보낸 캡처(오늘의 소식·날씨·금융·로그인·실시간)에서 관심사를 자동으로 뽑은 사람
#      → 기사 사진은 사용자 캡처에서 잘라 씀 (로컬 시안 전용, 커밋하지 않음)
#  f2: 관심사를 '쇼핑 · 블로그'로 직접 고른 사람
#      → 글은 2026-12-15 Claude in Chrome으로 다음 '쇼핑'·'카페・스토리(티스토리)'에서 수집, 사진은 자리만
# 사용: python gen_widget2.py <출력 폴더> <캡처 7.png 경로>
import base64, os, sys
from gen_widget import (S, W, FONT, PAGE, CARD, INK, SUB, LINE, YEL, BLUE, RED, TAB_ON,
                        tw, wrap, photo, right_column, NEWS)

OUT = sys.argv[1]
SHOT = sys.argv[2]


def shot_defs():
    with open(SHOT, "rb") as f:
        data = base64.b64encode(f.read()).decode()
    return f'<defs><image id="shot" width="1183" height="841" href="data:image/png;base64,{data}"/></defs>'


def crop(s, x, y, w, h, sx, sy, sw, sh):
    # 캡처의 (sx, sy, sw, sh) 부분을 (x, y, w, h)에 채움
    s.raw(f'<svg x="{x}" y="{y}" width="{w}" height="{h}" viewBox="{sx} {sy} {sw} {sh}" '
          f'preserveAspectRatio="xMidYMid slice"><use href="#shot"/></svg>')
    s.rect(x, y, w, h, "none", 10, LINE)


def top(s, mode, interest, why):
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
    s.rect(32, 96, 900, 64, CARD, 14, INK, 2)
    s.num(66, 128, 1)
    s.text(96, 136, "검색어를 말하거나 입력하세요", 22, SUB)
    s.rect(808, 104, 116, 48, YEL, 10, INK, 1.5)
    s.text(866, 136, "검색", 22, INK, 700, "middle")
    # 관심사 칸: 방식 표시 + 관심사 + 이유
    s.rect(956, 96, 452, 64, CARD, 14, LINE)
    auto = mode == "자동"
    s.rect(976, 110, 92 if auto else 112, 36, "#e7f6ec" if auto else TAB_ON, 18)
    s.text(1022 if auto else 1032, 135, "자동 켜짐" if auto else "직접 고름", 18, "#0b7a3e" if auto else BLUE, 700, "middle")
    s.text(1084 if auto else 1104, 136, interest, 21, INK, 700)
    s.text(1388, 136, "설정", 20, BLUE, 600, "end")
    s.text(32, 196, why, 20, SUB)


def head(s, x0, y, title, tabs, sel, n, w=900):
    s.text(x0 + 28, y + 52, title, 28, INK, 800)
    tx = x0 + 28 + tw(title, 28) + 40
    for t in tabs:
        tw_ = tw(t, 20) + 64
        on = t == sel
        s.rect(tx, y + 22, tw_, 48, TAB_ON if on else CARD, 24, BLUE if on else "#c9ced6", 2 if on else 1.5)
        s.num(tx + 22, y + 46, n, 13)
        s.raw(f'<text x="{tx + 42}" y="{y + 53}" font-family="{FONT}" font-size="20" '
              f'font-weight="{700 if on else 500}" fill="{BLUE if on else INK}">{t}</text>')
        tx += tw_ + 10
        n += 1
    return n


def pager(s, x0, y, w, label, total, n):
    s.rect(x0 + 160, y, 170, 52, CARD, 12, INK, 1.5)
    s.num(x0 + 186, y + 26, n, 15)
    s.text(x0 + 262, y + 34, "◀ 이전", 20, INK, 600, "middle")
    s.text(x0 + w / 2, y + 34, f"{label} 1 / {total}", 22, INK, 700, "middle")
    s.rect(x0 + w - 330, y, 170, 52, CARD, 12, INK, 1.5)
    s.num(x0 + w - 304, y + 26, n + 1, 15)
    s.text(x0 + w - 228, y + 34, "다음 ▶", 20, INK, 600, "middle")
    return y + 52, n + 2


def card(s, x0, y0, y1, w=900):
    s.p.insert(s.mark, f'<rect x="{x0}" y="{y0}" width="{w}" height="{y1 - y0}" rx="18" fill="{CARD}" stroke="{LINE}" stroke-width="1.5"/>')


# 캡처 7.png에서 기사 사진 위치 (가로 1183 × 세로 841)
CROPS = [(55, 146, 251, 147), (330, 146, 250, 147), (55, 440, 251, 147), (330, 440, 250, 147)]


def news_photos(s, y0, n):
    x0, w = 32, 900
    s.mark = len(s.p)
    n = head(s, x0, y0, "오늘의 소식", ["뉴스", "스포츠", "연예", "경제", "많이 본"], "뉴스", n)
    y = y0 + 96
    for i, (title, src, kind) in enumerate(NEWS):
        photo_ = kind == "photo"
        tx0 = x0 + 84 + (196 if photo_ else 0)
        lines = wrap(title, 22, x0 + w - 28 - tx0)
        h = max(124 if photo_ else 0, 22 + 34 * len(lines) + (34 if src else 0))
        s.num(x0 + 44, y + 30, n, 15)
        if photo_:
            crop(s, x0 + 72, y + 6, 180, 112, *CROPS[i])
        ty = y + 32
        for ln in lines:
            s.text(tx0, ty, ln, 22, INK, 600); ty += 34
        if src:
            s.text(tx0, ty, src, 20, SUB)
        s.raw(f'<line x1="{x0 + 24}" y1="{y + h + 10}" x2="{x0 + w - 24}" y2="{y + h + 10}" stroke="{LINE}"/>')
        y += h + 22
        n += 1
    y, n = pager(s, x0, y + 6, w, "뉴스", 17, n)
    y += 28
    card(s, x0, y0, y)
    return y, n


SHOP = [
    ("베링거 X32 PRODUCER 랙 마운트형 디지털믹서 (재고 보유)", "", "1,820,000원", "스택오디오"),
    ("디온리 올스텐 2단 계란찜기 14구 반숙 에그쿠커 타이머 달걀삶는기계 NBE328S", "54%", "35,800원", "THEONLY 디온리"),
    ("카멜 IPS 광시야각 디지털액자 PF1530IPS 블랙 15.6인치 FHD 1920x1080 HDMI 전자액자 미니모니터 스마트액자", "", "196,100원", "쿠팡"),
    ("메이크온 온페이스 LED 마스크 뷰티디바이스 1ea", "26%", "1,405,260원", "메이크온"),
    ("26년형 현대큐밍 냉장고 500리터 2도어 515L 일반 가정용 사무실 오피스텔 대용량 QRTA51TS3T", "36%", "569,000원", "큐에이드 스토어"),
    ("케어팟 미니 제로 사무실 탁상용 신생아 아기 가습기 MS021P", "44%", "99,000원", "carepod"),
]
BLOG = [
    ("진안 운장산(마조마을 코스: 등산로의 흔적이 사라지다.)", "바위손 산악"),
    ("2027년 어린이집 비용 및 보육료 지원금 총정리 (만 3세 무상보육·급간식비·추가부담금)", "짹빡이네"),
    ("[오사카 노포 야타이 비법] 양배추와 자투리 채소 한 통 다 들어가는 오코노미야끼", "ma94"),
    ("여권 재발급 온라인 신청 방법 — 수수료·사진 규격·방문 수령 정리", "예단나"),
    ("[여주] 신지리에 재두루미, 기러기 보러 갔다가..", "앟비야의 자전거 탄 풍경 걸어다닌 풍경"),
]


def shop_widget(s, y0, n):
    x0, w = 32, 900
    s.mark = len(s.p)
    n = head(s, x0, y0, "쇼핑", ["디지털/가전", "식품", "생활/건강", "화장품/미용"], "디지털/가전", n)
    y = y0 + 96
    colw = (w - 48 - 20) / 2
    for r in range(0, len(SHOP), 2):
        row_h = 0
        for c in range(2):
            name, off, price, store = SHOP[r + c]
            cx = x0 + 24 + c * (colw + 20)
            tx0 = cx + 156
            lines = wrap(name, 20, cx + colw - 16 - tx0)
            h = max(150, 16 + 30 * len(lines) + 76)
            row_h = max(row_h, h)
        for c in range(2):
            name, off, price, store = SHOP[r + c]
            cx = x0 + 24 + c * (colw + 20)
            s.rect(cx, y, colw, row_h, "#fafbfc", 14, LINE)
            s.num(cx + 26, y + 30, n, 15)
            photo(s, cx + 16, y + 52, 128, 88, "상품 사진")
            tx0 = cx + 156
            ty = y + 34
            for ln in wrap(name, 20, cx + colw - 16 - tx0):
                s.text(tx0, ty, ln, 20, INK, 500); ty += 30
            ty += 10
            px = tx0
            if off:
                s.text(px, ty, off, 24, RED, 800); px += tw(off, 24) * 1.15 + 16
            s.text(px, ty, price, 24, INK, 800)
            s.text(tx0, ty + 32, store, 20, SUB)
            n += 1
        y += row_h + 16
    y, n = pager(s, x0, y + 6, w, "디지털/가전", 10, n)
    y += 28
    card(s, x0, y0, y)
    return y, n


def blog_widget(s, y0, n):
    x0, w = 32, 900
    s.mark = len(s.p)
    n = head(s, x0, y0, "블로그 · 카페", ["티스토리", "카페"], "티스토리", n)
    y = y0 + 96
    for title, author in BLOG:
        tx0 = x0 + 84 + 156
        lines = wrap(title, 22, x0 + w - 28 - tx0)
        h = max(96, 22 + 34 * len(lines) + 34)
        s.num(x0 + 44, y + 30, n, 15)
        photo(s, x0 + 72, y + 6, 140, 88, "글 사진")
        ty = y + 32
        for ln in lines:
            s.text(tx0, ty, ln, 22, INK, 600); ty += 34
        s.text(tx0, ty, author, 20, SUB)
        s.raw(f'<line x1="{x0 + 24}" y1="{y + h + 10}" x2="{x0 + w - 24}" y2="{y + h + 10}" stroke="{LINE}"/>')
        y += h + 22
        n += 1
    s.text(x0 + 28, y + 14, "광고 글 1개는 뺐어요", 20, SUB)
    y += 44
    card(s, x0, y0, y)
    return y, n


def others(s, y, n, what):
    s.rect(32, y, W - 64, 76, CARD, 18, LINE)
    s.num(66, y + 38, n)
    s.text(96, y + 46, "다른 것도 보기 ▼", 22, INK, 700)
    s.text(300, y + 46, what, 20, SUB)
    s.text(W - 56, y + 46, "광고 9개, 화면 도구 10개는 숨겼어요", 20, SUB, 400, "end")
    return y + 76


def caption(s, y, lines):
    for ln in lines:
        s.text(32, y, ln, 18, SUB); y += 28
    return y


def save(s, name, h, defs=""):
    svg = s.svg(h)
    if defs:
        svg = svg.replace('viewBox="0 0 %d %d">' % (W, h), 'viewBox="0 0 %d %d">' % (W, h) + defs, 1)
    with open(os.path.join(OUT, name), "w", encoding="utf-8") as f:
        f.write(svg)
    print(name, h)


COMMON = ["· 오른쪽 열은 고정 순서: 로그인 → 실시간 → 날씨 → 증권 (날씨의 동네 이름은 개인정보라 뺌)",
          "· 글은 원문 그대로(자르지 않고 줄바꿈). 번호는 음성용으로 작게, 누르면 실제 사이트 버튼을 누름(T-10)"]

# f1: 캡처에서 자동으로 뽑은 관심사
s = S()
top(s, "자동", "뉴스 · 날씨 · 증권 · 실시간",
    "자주 본 화면(오늘의 소식, 날씨, 금융, 실시간 트렌드)에서 관심사를 뽑았어요. 설정에서 '직접 고르기'로 바꿀 수 있어요")
ly, n = news_photos(s, 220, 2)
ry, n = right_column(s, 220, n)
y = others(s, max(ly, ry) + 20, n, "쇼핑 · 카페 · 지도 · 메일 · 사이트 메뉴") + 36
y = caption(s, y, ["버전 1 · 관심사 자동 추출: 사용자 캡처 4장(오늘의 소식·날씨/금융·로그인·실시간)을 '자주 본 화면'으로 보고 관심사를 뽑음",
                   "· 기사 사진은 사용자 캡처에서 잘라 넣음 (실제 화면은 사이트 사진 주소를 그대로 씀)"] + COMMON) + 10
save(s, "draft-f1-auto-interest.svg", y, shot_defs())

# f2: 쇼핑 · 블로그를 직접 고른 사람
s = S()
top(s, "직접", "쇼핑 · 블로그",
    "직접 고른 관심사로 보여 줘요. 뉴스는 아래 '다른 것도 보기'에 있어요")
ly, n = shop_widget(s, 220, 2)
ly, n = blog_widget(s, ly + 20, n)
ry, n = right_column(s, 220, n)
y = others(s, max(ly, ry) + 20, n, "오늘의 소식 · 지도 · 메일 · 스포츠 · 사이트 메뉴") + 36
y = caption(s, y, ["버전 2 · 관심사 직접 고르기(쇼핑 · 블로그): 다음 '쇼핑'과 '카페・스토리 > 티스토리' 위젯을 크게",
                   "· 상품 이름은 자르지 않음, 할인율은 빨강, 가격은 크게. 사진은 시안에서는 자리만 (실제 화면은 사이트 사진)"] + COMMON) + 10
save(s, "draft-f2-shopping-blog.svg", y)
