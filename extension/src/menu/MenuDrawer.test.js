import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { pathToFileURL } from 'node:url'
import { JSDOM } from 'jsdom'
import { compileScript, parse } from '@vue/compiler-sfc'
import { MESSAGE_TYPES } from '../shared/messages.js'

const deferred = () => {
  let resolve
  const promise = new Promise(done => { resolve = done })
  return { promise, resolve }
}
const svgImage = svg => 'data:image/svg+xml;base64,' + Buffer.from(svg).toString('base64')
const session = id => ({ id, code: '123456', qr_image: svgImage('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 30 30"><rect width="30" height="30" fill="white"/><path d="M1 1h5v5H1z"/></svg>') })

test('T-23 메뉴의 실제 렌더링과 비동기 흐름', async t => {
  t.mock.timers.enable({ apis: ['setTimeout', 'setInterval'] })
  const timers = t.mock.timers
  const dom = new JSDOM('<div id="host"></div>')
  const previous = new Map()
  const listeners = new Set()
  const calls = []
  let respond
  const globals = {
    window: dom.window, document: dom.window.document,
    ...Object.fromEntries(['Document', 'ShadowRoot', 'Element', 'HTMLElement', 'SVGElement', 'Node', 'DOMParser'].map(key => [key, dom.window[key]])),
    getComputedStyle: dom.window.getComputedStyle.bind(dom.window),
    ResizeObserver: class { observe() {} disconnect() {} },
    requestAnimationFrame: () => 1, cancelAnimationFrame() {},
    chrome: {
      storage: { local: { get: async () => ({}), set: async () => {} } },
      runtime: {
        onMessage: { addListener: listener => listeners.add(listener), removeListener: listener => listeners.delete(listener) },
        sendMessage: async message => { calls.push(message); return respond(message) },
      },
    },
  }
  for (const [key, value] of Object.entries(globals)) {
    previous.set(key, Object.getOwnPropertyDescriptor(globalThis, key))
    Object.defineProperty(globalThis, key, { configurable: true, writable: true, value })
  }
  const { createApp, nextTick, shallowRef } = await import('vue')
  const url = new URL('./MenuDrawer.vue', import.meta.url)
  const { descriptor } = parse(await readFile(url, 'utf8'))
  let code = compileScript(descriptor, { id: 'menu-test', inlineTemplate: true }).content
  const require = createRequire(import.meta.url)
  code = code.replace(/from\s+['"]([^'"]+)['"]/g, (_, specifier) =>
    `from ${JSON.stringify(specifier.startsWith('.') ? new URL(specifier, url).href : pathToFileURL(require.resolve(specifier)).href)}`)
  const { default: MenuDrawer } = await import(`data:text/javascript;base64,${Buffer.from(code).toString('base64')}`)
  const shadow = document.getElementById('host').attachShadow({ mode: 'open' })
  const root = document.createElement('div')
  shadow.append(root)
  let app
  const executed = []
  let overlay
  const flush = async () => { for (let i = 0; i < 12; i++) await nextTick() }
  const button = label => [...root.querySelectorAll('button')].find(element => element.getAttribute('aria-label') === label)
  const click = async label => { assert.ok(button(label), label); button(label).click(); await flush() }
  const key = async value => { window.dispatchEvent(new dom.window.KeyboardEvent('keydown', { key: value, cancelable: true })); await flush() }
  const input = async value => {
    const element = root.querySelector('#sm-query')
    element.value = value
    element.dispatchEvent(new dom.window.Event('input', { bubbles: true }))
    await flush()
  }
  const transcript = async text => {
    for (const listener of listeners) listener({ type: MESSAGE_TYPES.SPEECH_TEXT, payload: { transcript: text } }, {}, () => {})
    await flush()
  }
  const menuSettings = shallowRef()
  async function mount(handler = () => ({ ok: true })) {
    app?.unmount()
    calls.length = 0
    respond = handler
    overlay = false
    app = createApp(MenuDrawer, { ctx: {
      menuSettings, hasBadges: () => true, runCommand: async cmd => { executed.push(cmd); return { ok: true } },
      toggleOverlay: () => { overlay = !overlay }, isOverlayOpen: () => overlay,
      getPageModel: () => ({ blocks: [{ text: '화면 글' }] }),
    } })
    app.mount(root)
    await flush()
    await click('ScreenMate 메뉴 열기')
  }
  t.after(() => {
    app?.unmount()
    dom.window.close()
    for (const [key, original] of previous) {
      if (original) Object.defineProperty(globalThis, key, original)
      else delete globalThis[key]
    }
  })

  await t.test('네 버튼과 쉬운 화면의 외부 변경을 동기화한다', async t => {
    await mount()
    assert.equal(root.querySelectorAll('.sm-action').length, 4)
    await click('1 쉬운 화면 켜기')
    // 쉬운 화면을 켜면 메뉴 창을 접어 화면을 가리지 않는다.
    assert.equal(root.querySelectorAll('.sm-action').length, 0)
    await click('ScreenMate 메뉴 열기')
    assert.equal(button('1 쉬운 화면 끄고 원래 화면으로').getAttribute('aria-pressed'), 'true')
    assert.match(button('1 쉬운 화면 끄고 원래 화면으로').textContent, /원래 화면/)
    assert.doesNotMatch(button('1 쉬운 화면 끄고 원래 화면으로').textContent, /원래 화면으로/)
    await click('1 쉬운 화면 끄고 원래 화면으로')
    assert.equal(overlay, false)
    overlay = true
    timers.tick(1000)
    await flush()
    assert.ok(button('1 쉬운 화면 끄고 원래 화면으로'))
    await click('ScreenMate 메뉴 닫기')
    overlay = false
    await click('ScreenMate 메뉴 열기')
    assert.ok(button('1 쉬운 화면 켜기'))
    app.unmount(); app = null
  })

  await t.test('요약을 멈추면 요약 상자가 사라지고 늦은 재생 응답은 무시한다', async () => {
    const playback = deferred()
    await mount(({ type, payload }) => type === MESSAGE_TYPES.PAGE_PARSED
      ? { data: { title: '요약', sentences: ['첫 문장'] } }
      : payload?.stop ? { ok: true } : playback.promise)
    await click('2 요약 듣기')
    assert.ok(root.textContent.includes('첫 문장'))
    await click('2 요약 멈추기')
    playback.resolve({ ok: true })
    await flush()
    assert.equal(root.querySelector('.sm-summary'), null)
    assert.ok(!root.textContent.includes('첫 문장'))
    assert.ok(button('2 요약 듣기'))
  })

  await t.test('통합 메뉴에서 무료 풀이와 AI 답변을 구분하고 화면 명령은 자동 전송하지 않는다', async () => {
    await mount(() => ({ data: { answer: '쉬운 답변' } }))
    await click('4 질문하기 펼치기')
    await click('이 글의 쉬운 말 풀이')
    assert.ok(root.querySelector('section[aria-label="쉬운 말 풀이"]'))
    await transcript('글자 크게')
    assert.ok(root.textContent.includes('화면 명령 실행'))
    assert.equal(calls.length, 0)
    await input('글자 크기 설정 방법')
    await click('AI에게 질문하기')
    assert.deepEqual(calls.at(-1).payload, { question: '글자 크기 설정 방법' })
    assert.ok(root.textContent.includes('쉬운 답변'))
  })

  await t.test('질문 다듬기 → 검색 → 다시 묻기와 마이크 입력을 처리한다', async () => {
    await mount(({ payload }) => payload.refine ? { data: { query: '서울 날씨' } } : {
      data: { items: [{ url: 'https://example.test', title: '오늘 날씨', description: '맑음' }] },
    })
    await click('4 질문하기 펼치기')
    await input('  오늘 그거 날씨  ')
    await click('4-1 질문 다듬기')
    assert.deepEqual(calls.at(-1).payload, { refine: '오늘 그거 날씨' })
    assert.ok(root.textContent.includes('서울 날씨'))
    await click('4-3 이걸로 검색')
    assert.deepEqual(calls.at(-1).payload, { query: '서울 날씨' })
    assert.equal(root.querySelector('a').target, '_blank')
    await click('4-4 다시 묻기')
    assert.equal(root.querySelector('.sm-refined'), null)
    assert.equal(root.querySelector('a'), null)
    assert.equal(shadow.activeElement, root.querySelector('input'))
    await click('ScreenMate 메뉴 닫기')
    await transcript('내일 날씨')
    assert.equal(root.querySelector('input').value, '내일 날씨')
    assert.deepEqual(calls.at(-1).payload, { refine: '내일 날씨' })
    assert.ok(button('4 질문하기 접기'))
  })

  await t.test('수정한 질문에 이전 다듬기·검색 응답을 표시하지 않는다', async () => {
    const old = deferred()
    await mount(() => old.promise)
    await click('4 질문하기 펼치기')
    await input('이전 질문')
    await click('4-1 질문 다듬기')
    await input('새 질문')
    old.resolve({ data: { query: '이전 검색어' } })
    await flush()
    assert.equal(root.querySelector('.sm-refined'), null)
    respond = () => ({ error: '검색할 내용을 다시 말해 주세요.' })
    await click('4-1 질문 다듬기')
    assert.ok(root.textContent.includes('검색할 내용을 다시 말해 주세요.'))
  })

  await t.test('연결 실패 후 다시 시도하면 QR을 표시한다', async () => {
    await mount(() => ({ error: '서버 연결 실패' }))
    await click('3 휴대폰 연결 QR 열기')
    assert.ok(root.textContent.includes('웹에서 QR 열기'))
    respond = () => ({ data: session(11) })
    await click('QR 다시 만들기')
    assert.ok(root.querySelector('.sm-qr svg'))
    assert.ok(!root.textContent.includes('웹에서 QR 열기'))
    await key('Escape')
  })

  await t.test('QR은 실행 요소를 지운 SVG로 삽입하고 Esc로 세션을 종료한다', async t => {
    const data = session(7)
    data.qr_image = svgImage('<svg xmlns="http://www.w3.org/2000/svg" onload="bad()" viewBox="0 0 30 30"><script>bad()</script><foreignObject><div>bad</div></foreignObject><path onclick="bad()" style="fill:url(https://example.test)" d="M1 1h5v5H1z"/><image href="https://example.test"/></svg>')
    await mount(({ payload }) => payload.action === 'create' ? { data } : { ok: true })
    await click('3 휴대폰 연결 QR 열기')
    assert.equal(root.querySelector('#sm-drawer'), null)
    assert.equal(root.querySelector('[role="dialog"]').getAttribute('aria-modal'), 'true')
    assert.equal(shadow.activeElement, button('3-2 휴대폰 연결 닫기'))
    const qr = root.querySelector('.sm-qr svg')
    assert.ok(qr)
    assert.equal(qr.querySelector('script,foreignObject,image,[onclick],[style]'), null)
    assert.equal(qr.hasAttribute('onload'), false)
    assert.equal(root.querySelector('img'), null)
    assert.equal(root.textContent.includes('123456'), false)
    await key('Tab')
    assert.equal(shadow.activeElement, button('3-2 휴대폰 연결 닫기'))
    await key('Escape')
    assert.equal(root.querySelector('[role="dialog"]'), null)
    assert.equal(shadow.activeElement, button('ScreenMate 메뉴 열기'))
    assert.deepEqual(calls.at(-1).payload, { action: 'close', id: 7 })
    const count = calls.length
    timers.tick(5000)
    await flush()
    assert.equal(calls.length, count)
    app.unmount(); app = null
  })

  await t.test('QR 생성 전에 닫으면 늦게 생성된 세션도 삭제한다', async () => {
    const create = deferred()
    await mount(({ payload }) => payload.action === 'create' ? create.promise : { ok: true })
    await click('3 휴대폰 연결 QR 열기')
    await key('Escape')
    create.resolve({ data: session(8) })
    await flush()
    assert.deepEqual(calls.at(-1).payload, { action: 'close', id: 8 })
    assert.equal(root.querySelector('[role="dialog"]'), null)
  })

  await t.test('새 녹음은 이전 질문을 지우고 명시적인 번호 클릭은 한 번 실행한다', async () => {
    await mount()
    await click('4 질문하기 펼치기')
    await input('이전 질문')
    await click('4-2 말로 묻기')
    assert.equal(root.querySelector('#sm-query').value, '')
    await transcript('육 번 눌러 줘.')
    assert.deepEqual(executed, [{ action: 'OPEN', target: '6' }])
    assert.ok(!calls.some(({payload}) => payload.refine || payload.question))
    await transcript('6번')
    assert.equal(executed.length, 1)
  })

  await t.test('휴대폰 글을 받으면 QR을 닫고 질문을 바로 다듬는다', async t => {
    let polls = 0
    await mount(({ payload }) => {
      if (payload.action === 'create') return { data: session(9) }
      if (payload.action === 'poll') return { data: { status: 'connected', items: ++polls === 1 ? [] : polls === 2 ? [{ id: 2, text: '버스 시간' }] : [{ id: 3, text: '6번 눌러줘' }] } }
      if (payload.refine) return { data: { query: '버스 시간표' } }
      return { ok: true }
    })
    await click('3 휴대폰 연결 QR 열기')
    timers.tick(1000)
    await flush()
    assert.ok(root.textContent.includes('휴대폰이 연결됐어요. 휴대폰에 말해 보세요'))
    timers.tick(1000)
    await flush()
    assert.equal(root.querySelector('[role="dialog"]'), null)
    assert.equal(root.querySelector('input').value, '버스 시간')
    assert.ok(root.textContent.includes('버스 시간표'))
    assert.equal(shadow.activeElement, root.querySelector('input'))
    timers.tick(1000)
    await flush()
    assert.equal(root.querySelector('input').value, '6번 눌러줘')
    assert.ok(!root.textContent.includes('버스 시간표'))
    assert.ok(root.textContent.includes('화면 명령 실행'))
    await click('3 휴대폰 연결 끊기')
    assert.ok(calls.some(({ payload }) => payload.action === 'close' && payload.id === 9))
    app.unmount(); app = null
  })

  await t.test('인증 실패는 로그인 버튼을 제공하고 종료 상태는 폴링을 중단한다', async t => {
    await mount(({ payload }) => payload.action === 'create' ? { error: '로그인 필요', status: 401 } : { ok: true })
    await click('3 휴대폰 연결 QR 열기')
    assert.ok(root.textContent.includes('ScreenMate 웹에서 먼저 로그인해 주세요'))
    await click('3-1 로그인하러 가기')
    assert.deepEqual(calls.at(-1).payload, { action: 'open-web' })
    for (const status of [401, 404, 410]) {
      await mount(({ payload }) => payload.action === 'create' ? { data: session(10) } : { error: '연결 종료', status })
      await click('3 휴대폰 연결 QR 열기')
      timers.tick(1000)
      await flush()
      const count = calls.length
      timers.tick(5000)
      await flush()
      assert.equal(calls.length, count)
      assert.ok(root.textContent.includes(status === 401 ? '로그인해 주세요' : '연결 종료'))
    }
    app.unmount(); app = null
  })
  await t.test('웹 설정은 메뉴 위치와 펼침을 바꾸고, 버튼은 시안 순서 4개로 고정한다', async () => {
    await mount()
    await click('ScreenMate 메뉴 닫기')
    menuSettings.value = { menu_side: 'left', menu_open: true, menu_buttons: ['font','phone','easy'], phone_enabled: false }
    await flush()
    assert.equal(root.querySelector('.sm-handle').style.left, '52px')
    assert.deepEqual([...root.querySelectorAll('.sm-action')].map(el => el.ariaLabel),
      ['1 쉬운 화면 켜기', '2 요약 듣기', '3 휴대폰 연결 QR 열기', '4 질문하기 펼치기'])
    menuSettings.value = null
    await flush()
    assert.equal(root.querySelector('.sm-drawer'), null)
  })
})
