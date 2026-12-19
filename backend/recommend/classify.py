import re


FUNCTION_WORDS = {
    "search": ("검색", "search"),
    "login": ("로그인", "회원가입", "login", "signin", "signup"),
    "pay": ("결제", "구매", "주문", "payment"),
    "apply": ("신청", "접수", "예약", "신청하기"),
    "lookup": ("조회", "확인"),
    "support": ("고객센터", "문의", "도움말", "support", "help"),
    "nav": ("홈", "메뉴", "더보기", "home", "menu"),
}
FUNCTION_LABELS = {
    "search": "검색", "login": "로그인·회원가입", "lookup": "조회·확인",
    "apply": "신청·예약", "pay": "결제·구매", "support": "도움말",
    "nav": "메뉴 이동", "content": "글 읽기",
}


def classify(label):
    # 긴 기사 제목의 '신청', '검색' 같은 단어를 실행 버튼으로 분류하지 않는다.
    if len(label) > 25:
        return "content"
    compact = re.sub(r"\s+", "", label).lower()
    for function_type, words in FUNCTION_WORDS.items():
        if any(word in compact for word in words):
            return function_type
    return "content"
