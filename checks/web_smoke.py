"""Optional browser smoke test against local servers with a test account only."""
from getpass import getpass
import os
from playwright.sync_api import sync_playwright

username = os.getenv("SM_TEST_USER") or input("테스트 계정 아이디: ")
password = os.getenv("SM_TEST_PASSWORD") or getpass("테스트 계정 비밀번호: ")
with sync_playwright() as runtime:
    browser = runtime.chromium.launch(executable_path=os.getenv("SM_CHROMIUM"))
    page = browser.new_page(viewport={"width": 390, "height": 844})
    page.set_default_timeout(10000)
    page.goto("http://localhost:5173/words")
    page.fill("#login-username", username)
    page.fill("#login-password", password)
    page.press("#login-password", "Enter")
    page.fill("#words-text", "가드닝을 배워요.")
    page.get_by_text("무료 단어 풀이", exact=True).click()
    page.get_by_text("가드닝(생활 원예)을 배워요.", exact=True).wait_for()
    page.goto("http://localhost:5173/remote")
    with page.expect_response("**/api/voice-sessions/") as response:
        page.get_by_text("연결 QR 만들기", exact=True).click()
    pair = response.value.json()["pair_url"]
    if not pair.startswith(("http://localhost:5173/remote/", "https://127.0.0.1:8142/remote/")):
        raise RuntimeError("로컬 테스트용 QR 주소를 사용하세요.")
    phone = browser.new_page(viewport={"width": 390, "height": 844})
    if pair.startswith("https://127.0.0.1:8142/"):
        # 터널이 TLS를 종료한 뒤 로컬 HTTP로 요청을 넘기는 부분을 모사한다.
        def forward(route):
            route.fulfill(response=route.fetch(url=route.request.url.replace("https://", "http://", 1)))
        phone.route("https://127.0.0.1:8142/**", forward)
    phone.goto(pair)
    phone.get_by_text("PC에 연결하기", exact=True).click()
    phone.fill("#phone-dictation", "화면 확대")
    phone.get_by_text("PC에 보내기", exact=True).click()
    page.wait_for_function("document.querySelector('#phone-search').value === '화면 확대'")
    for tab in [page, phone]:
        assert tab.evaluate("document.documentElement.scrollWidth <= innerWidth")
    page.get_by_text("네이버에서 검색", exact=True).click()
    page.get_by_text("네이버에서 검색 결과 열기").wait_for()
    page.get_by_text("연결 끊기", exact=True).click()
    page.goto("http://localhost:5173/settings")
    page.get_by_text("내 이용 기록", exact=False).first.click()
    page.get_by_text("기록 보기", exact=True).click()
    page.get_by_text("화면 확대", exact=False).last.wait_for()
    page.goto("http://localhost:5173/community")
    page.locator("h1").first.wait_for()
    print("로그인·풀이·QR·전송·화면 너비·검색·기록·커뮤니티 확인 완료")
    browser.close()
