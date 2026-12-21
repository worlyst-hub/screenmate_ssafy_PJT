"""Run from repo root with a disposable local test account after building extension."""
import os
from playwright.sync_api import sync_playwright, expect

with sync_playwright() as runtime:
    browser = runtime.chromium.launch(executable_path=os.getenv("SM_CHROMIUM"))
    page = browser.new_page()
    page.set_default_timeout(8000)
    page.goto("http://localhost:5173/settings")
    page.fill("#login-username", os.environ["SM_TEST_USER"])
    page.fill("#login-password", os.environ["SM_TEST_PASSWORD"])
    page.press("#login-password", "Enter")
    page.get_by_text("원래 화면에 번호 표시", exact=True).click()
    page.get_by_role("tab", name="메뉴·폰 연결").click()
    page.get_by_label("메뉴 왼쪽").click()
    for name in ["메뉴 펼쳐 두기", "폰으로 말하기 사용"]:
        button = page.get_by_label(name)
        if button.get_attribute("aria-pressed") != "true":
            button.click()
    with page.expect_response(lambda r: r.url.endswith("/users/me/settings/") and r.request.method == "PUT") as saved:
        page.get_by_label("저장하기", exact=True).click()
    assert saved.value.ok
    written = saved.value.json()
    with page.expect_response(lambda r: r.url.endswith("/users/me/settings/") and r.request.method == "GET") as loaded:
        page.reload()
    settings = loaded.value.json()
    assert settings == written and settings["default_mode"] == "badge"
    assert settings["phone_enabled"] and settings["menu_open"] and settings["menu_side"] == "left"

    # Supply the saved settings across a simulated Chrome runtime boundary.
    tab = browser.new_page()
    tab.set_default_timeout(6000)
    tab.on("pageerror", lambda error: print(error.message))
    tab.route("http://local.test/**", lambda route: route.fulfill(content_type="text/html; charset=utf-8",
        body='<main style="margin:100px 500px"><button onclick="this.textContent=123">공지사항 보기</button></main>'))
    tab.goto("http://local.test/")
    tab.evaluate("""settings => {
      window.listeners = []
      window.chrome.storage = {local:{get:async()=>({sm_settings:settings})},onChanged:{addListener(){}}}
      window.chrome.runtime = {onMessage:{addListener:f=>listeners.push(f)},sendMessage:async()=>({ok:true})}
      window.emit = (type,payload) => listeners.forEach(f=>f({type,payload},{},()=>{}))
    }""", settings)
    tab.add_script_tag(path="extension/dist/content.js")
    expect(tab.locator(".sm-handle")).to_have_css("left", "52px")
    expect(tab.get_by_label("3 휴대폰 연결 QR 열기")).to_be_visible()
    tab.evaluate("emit('OVERLAY_TOGGLE')")
    badge = tab.locator(".sm-layout > div[aria-hidden=true] span")
    expect(badge).to_have_text("1")
    tab.evaluate("emit('SPEECH_TEXT',{transcript:'1번 눌러 줘'})")
    tab.get_by_text("화면 명령 실행", exact=True).click()
    expect(tab.locator("main button").first).to_have_text("123")
    tab.evaluate("emit('OVERLAY_TOGGLE')")
    expect(badge).to_have_count(0)
    tab.evaluate("""document.querySelector('main').innerHTML =
      '<form role="search" onsubmit="event.preventDefault();window.searched=this.q.value"><input name="q" type="search" placeholder="검색"><button>검색</button></form>'""")
    tab.evaluate("emit('SPEECH_TEXT',{transcript:'기초 연금 검색해 줘'})")
    tab.get_by_text("화면 명령 실행", exact=True).click()
    tab.wait_for_function("window.searched === '기초 연금'")
    expect(tab.locator(".sm-overlay")).to_be_visible()
    browser.close()
    print("웹 설정 저장·조회, 확장 메뉴, 번호 표시·선택·종료, 검색 명령과 쉬운 화면 확인")
