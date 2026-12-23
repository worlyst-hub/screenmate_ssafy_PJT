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

test('T-36 메뉴 CSS는 사이트 기본 글자 크기에 의존하는 rem 단위를 쓰지 않는다', async () => {
  const css = await readFile(new URL('./drawer.css', import.meta.url), 'utf8')
  assert.doesNotMatch(css, /(?:\d|\.)rem\b/i)
})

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
  const transcript = async (text, microphoneId) => {
    if (!microphoneId) {
      await click('4 말로 질문하기')
      microphoneId = calls.at(-1).payload.microphoneId
    }
    for (const listener of listeners) listener({ type: MESSAGE_TYPES.SPEECH_TEXT, payload: { transcript: text, microphoneId } }, {}, () => {})
    await flush()
  }
  const menuSettings = shallowRef()
  let getPageModel
  async function mount(handler = () => ({ ok: true }), pageReader = () => ({ blocks: [{ text: '화면 글' }] }), run = async () => ({ ok: true })) {
    app?.unmount()
    calls.length = 0
    respond = handler
    getPageModel = pageReader
    overlay = false
    app = createApp(MenuDrawer, { ctx: {
      menuSettings, hasBadges: () => true, runCommand: async cmd => { executed.push(cmd); return run(cmd) },
      toggleOverlay: () => { overlay = !overlay }, isOverlayOpen: () => overlay,
      getPageModel: () => getPageModel(),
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

  await t.test('말로 질문하기는 추가 버튼 없이 마이크를 열고 이전 답변을 비운다', async () => {
    await mount(({payload}) => payload.question ? { data: {answer:'첫 답변'} } : {ok:true})
    await transcript('질문입니다')
    assert.ok(root.textContent.includes('첫 답변'))
    await click('4 말로 질문하기')
    assert.equal(calls.at(-1).payload.openMicrophone, true)
    assert.ok(!root.textContent.includes('첫 답변'))
    assert.equal(root.querySelector('input'), null)
    assert.equal(root.querySelectorAll('#sm-drawer button').length, 4)
  })

  await t.test('이전 질문의 늦은 응답을 무시한다', async () => {
    const old = deferred()
    await mount(() => old.promise)
    await transcript('첫 질문')
    respond = () => ({data:{answer:'새 답변'}})
    await transcript('새 질문')
    old.resolve({data:{answer:'오래된 답변'}})
    await flush()
    assert.ok(root.textContent.includes('새 답변'))
    assert.ok(!root.textContent.includes('오래된 답변'))
  })

  await t.test('질문에 현재 페이지를 붙이고 수집 실패나 빈 본문이면 질문만 보낸다', async () => {
    const page = { title: '현재 기사', blocks: [{ type: 'paragraph', text: '새 소식' }] }
    await mount(() => ({ data: { answer: '답변' }, ok: true }), () => page)
    await transcript('이 기사는 무슨 내용이야?')
    assert.deepEqual(calls.find(({ payload }) => payload.question).payload.page, page)
    for (const read of [() => { throw Error('수집 실패') }, () => ({ blocks: [] }),
      () => ({ blocks: [{ type: 'paragraph', text: ' ' }] })]) {
      getPageModel = read
      await transcript('다시 질문')
      assert.deepEqual(calls.filter(({ payload }) => payload.question).at(-1).payload, { question: '다시 질문' })
    }
  })

  await t.test('페이지를 읽는 동안 새 질문이 오면 이전 질문을 전송하지 않는다', async () => {
    const old = deferred()
    await mount(() => ({ ok: true, data: { answer: '답변' } }), () => old.promise)
    await transcript('이전 질문')
    getPageModel = () => ({ title: '새 페이지', blocks: [{ text: '새 본문' }] })
    await transcript('새 질문')
    old.resolve({ title: '이전 페이지', blocks: [{ text: '이전 본문' }] })
    await flush()
    assert.deepEqual(calls.filter(({ payload }) => payload.question).map(({ payload }) => payload.question), ['새 질문'])
  })

  await t.test('새 페이지는 QR과 연결 알림 없이 이어받고 이전 명령을 반복하지 않는다', async () => {
    executed.length = 0
    await mount(({ payload }) => {
      if (payload.action === 'resume') return { data: { id: 41, after: 7 } }
      if (payload.action === 'poll') return { data: { status: 'connected', items: [{ id: 7, text: '3번 클릭' }] } }
      return { ok: true }
    })
    assert.ok(button('3 휴대폰 연결 끊기'))
    assert.equal(root.querySelector('[role="dialog"]'), null)
    timers.tick(1000)
    await flush()
    assert.equal(calls.find(({ payload }) => payload.action === 'poll').payload.after, 7)
    assert.equal(root.querySelector('.sm-phone-notice'), null)
    assert.deepEqual(executed, [])
    app.unmount(); app = null
    assert.ok(!calls.some(({ payload }) => payload.action === 'close'))
  })

  await t.test('이어받기 응답이 늦게 와도 새 QR 연결을 덮어쓰지 않는다', async () => {
    const old = deferred()
    await mount(({ payload }) => {
      if (payload.action === 'resume') return old.promise
      if (payload.action === 'create') return { data: session(42) }
      return { data: { status: 'pending', items: [] } }
    })
    await click('3 휴대폰 연결 QR 열기')
    old.resolve({ data: { id: 41, after: 7 } })
    await flush()
    timers.tick(1000)
    await flush()
    assert.deepEqual(calls.filter(({ payload }) => payload.action === 'poll').map(({ payload }) => payload.id), [42])
    assert.ok(root.querySelector('[role="dialog"]'))
    await key('Escape')
  })

  await t.test('기사 요약 요청은 질문 API 대신 현재 페이지 요약으로 전달한다', async () => {
    await mount(({ type }) => type === MESSAGE_TYPES.PAGE_PARSED
      ? { data: { title: '기사', sentences: ['기사 핵심'] } } : { ok: true })
    await transcript('이 기사 요약해 줘')
    assert.ok(calls.some(({ type }) => type === MESSAGE_TYPES.PAGE_PARSED))
    assert.ok(!calls.some(({ payload }) => payload.question))
    assert.ok(root.textContent.includes('기사 핵심'))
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

  await t.test('시간 초과 후 재시도 중에는 상태만 조회하고 준비된 뒤 한 번만 생성한다', async () => {
    await mount(() => ({ error: '시간 초과', status: 408 }))
    await click('3 휴대폰 연결 QR 열기')
    const pending = deferred()
    respond = ({payload}) => payload.action === 'health' ? pending.promise : {data:session(12)}
    await click('QR 다시 만들기')
    assert.ok(root.textContent.includes('서버 연결을 확인하고 있어요'))
    pending.resolve({data:{status:'ok'}})
    await flush()
    assert.ok(root.querySelector('.sm-qr svg'))
    assert.deepEqual(calls.filter(c => c.type === MESSAGE_TYPES.PHONE_PAIR && c.payload.action !== 'resume').map(c => c.payload.action), ['create','health','create'])
    await key('Escape')
  })

  await t.test('계속 실패해도 재시도 횟수와 새로고침 안내를 보여 준다', async () => {
    await mount(() => { throw Error('Extension context invalidated.') })
    await click('3 휴대폰 연결 QR 열기')
    await click('QR 다시 만들기')
    assert.match(root.textContent, /2번째 시도 실패.*새로고침/)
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

  await t.test('오래된 마이크 탭과 중복 도착한 클릭은 실행하지 않는다', async () => {
    await mount()
    executed.length = 0
    await click('4 말로 질문하기')
    const old = calls.at(-1).payload.microphoneId
    await click('4 말로 질문하기')
    const latest = calls.at(-1).payload.microphoneId
    await transcript('5번 클릭', old)
    await transcript('6번 클릭', latest)
    await transcript('6번 클릭', latest)
    assert.deepEqual(executed, [{ action: 'OPEN', target: '6' }])
  })

  await t.test('PC에서 번호 클릭 명령은 AI에 보내지 않고 곧바로 실행한다', async () => {
    await mount()
    executed.length = 0
    await transcript('7번 클릭해 주세요.')
    assert.deepEqual(executed, [{ action: 'OPEN', target: '7' }])
    assert.ok(!calls.some(({payload}) => payload.refine || payload.question))
  })

  await t.test('표시한 답변만 확인하고 신경망 음성을 요청하며 새 말에 이전 읽기를 멈춘다', async () => {
    await mount(({ payload }) => payload.question ? { data: { answer: 'AI 답변' }, talkId: '표시 번호' } : { ok: true })
    await transcript('질문입니다')
    assert.ok(root.textContent.includes('AI 답변'))
    assert.deepEqual(calls.find(({ payload }) => payload.displayedAnswer)?.payload, { displayedAnswer: '표시 번호' })
    assert.deepEqual(calls.find(({ type, payload }) => type === MESSAGE_TYPES.SPEAK && payload.text)?.payload, { text: 'AI 답변' })
    const count = calls.length
    await transcript('아래로')
    const recent = calls.slice(count)
    assert.ok(recent.some(({ type, payload }) => type === MESSAGE_TYPES.SPEAK && payload.stop))
    assert.ok(recent.some(({ payload }) => payload.cancelAnswer))
  })

  await t.test('이전 답변과 서버에서 취소한 답변은 표시 확인도 재생도 하지 않는다', async () => {
    const old = deferred()
    await mount(({ payload }) => payload.question === '옛 질문' ? old.promise
      : payload.question ? { data: { answer: '새 답변' }, talkId: '새 번호' } : { ok: true })
    await transcript('옛 질문')
    await transcript('새 질문')
    old.resolve({ data: { answer: '늦은 답변' }, talkId: '옛 번호' })
    await flush()
    assert.deepEqual(calls.filter(({ payload }) => payload.displayedAnswer).map(({ payload }) => payload.displayedAnswer), ['새 번호'])
    assert.ok(!calls.some(({ payload }) => payload.text === '늦은 답변'))
    respond = ({ payload }) => payload.question ? { cancelled: true } : { ok: true }
    await transcript('취소할 질문')
    assert.ok(!root.textContent.includes('답변을 받지 못했어요.'))
  })

  await t.test('서버 요약은 신경망 음성, 기기에서 고른 문장은 로컬 전용으로 읽는다', async () => {
    const page = { title: '안내', blocks: [{ type: 'paragraph', text: '오늘부터 신청할 수 있어요. 준비물을 확인해 주세요.' }] }
    for (const server of [true, false]) {
      await mount(({ type }) => type === MESSAGE_TYPES.PAGE_PARSED
        ? server ? { data: { title: '안내', sentences: ['서버 요약'] } } : { error: '서버 실패' }
        : { ok: true }, () => page)
      await transcript('요약해줘')
      const playback = calls.filter(({ type, payload }) => type === MESSAGE_TYPES.SPEAK && payload.text)
      assert.equal(playback.length, 1)
      assert.equal(playback[0].payload.localOnly, !server)
      assert.equal(playback[0].payload.preferLocal, undefined)
    }
  })

  await t.test('명령 실행을 먼저 마친 뒤 확인·실패를 읽고 음성 재생 완료는 기다리지 않는다', async () => {
    for (const result of [{ ok: true }, { ok: false, needsConfirm: true }, { ok: false, message: '버튼을 찾지 못했어요.' }]) {
      const execution = deferred(), playback = deferred()
      await mount(({ type, payload }) => type === MESSAGE_TYPES.SPEAK && payload.text ? playback.promise : { ok: true },
        undefined, () => execution.promise)
      await transcript('1번 눌러줘')
      assert.ok(!calls.some(({ type, payload }) => type === MESSAGE_TYPES.SPEAK && payload.text))
      execution.resolve(result)
      await flush()
      const spoken = calls.find(({ type, payload }) => type === MESSAGE_TYPES.SPEAK && payload.text)
      assert.ok(spoken)
      assert.equal(spoken.payload.localOnly, undefined)
      if (result.needsConfirm) assert.equal(spoken.payload.text, '화면에서 한 번 더 확인해 주세요.')
      else if (!result.ok) assert.ok(root.textContent.includes(spoken.payload.text))
      else assert.equal(spoken.payload.text, '네, 1번을 열게요.')
      const before = calls.length
      app.unmount(); app = null
      await flush()
      assert.ok(!calls.slice(before).some(({ type, payload }) => type === MESSAGE_TYPES.SPEAK && payload.stop))
      playback.resolve({ ok: true })
    }
  })

  await t.test('화면 버튼을 손으로 눌렀을 때 명령 대답은 읽지 않는다', async () => {
    await mount()
    await click('1 쉬운 화면 켜기')
    assert.ok(!calls.some(({ type, payload }) => type === MESSAGE_TYPES.SPEAK && payload.text))
  })

  await t.test('휴대폰에서 새 번호 명령을 보내면 이전 답변을 지우고 실행한다', async t => {
    let polls = 0
    await mount(({ payload }) => {
      if (payload.action === 'create') return { data: session(9) }
      if (payload.action === 'poll') return { data: { status: 'connected', items: ++polls === 1 ? [] : polls === 2 ? [{ id: 2, text: '버스 시간' }] : [{ id: 3, text: '6번 눌러줘' }] } }
      if (payload.question) return { data: { answer: '버스 시간표' } }
      return { ok: true }
    })
    await click('3 휴대폰 연결 QR 열기')
    timers.tick(1000)
    await flush()
    assert.ok(root.textContent.includes('휴대폰이 연결됐어요. 휴대폰에 말해 보세요'))
    timers.tick(1000)
    await flush()
    assert.equal(root.querySelector('[role="dialog"]'), null)
    assert.ok(root.textContent.includes('버스 시간표'))
    timers.tick(1000)
    await flush()
    assert.deepEqual(executed.at(-1), { action: 'OPEN', target: '6' })
    assert.ok(!root.textContent.includes('버스 시간표'))
    const count = executed.length
    timers.tick(1000)
    await flush()
    assert.equal(executed.length, count)
    await click('ScreenMate 메뉴 열기')
    await click('3 휴대폰 연결 끊기')
    assert.ok(calls.some(({ payload }) => payload.action === 'close' && payload.id === 9))
    app.unmount(); app = null
  })

  await t.test('연결 즉시 QR만 닫고 초점을 돌리며 안내는 4초 후 사라져도 폴링과 명령은 유지한다', async () => {
    executed.length = 0
    let items = []
    await mount(({ payload }) => {
      if (payload.action === 'create') return { data: session(36) }
      if (payload.action === 'poll') return { data: { status: 'connected', items } }
      return { ok: true }
    })
    await click('3 휴대폰 연결 QR 열기')
    assert.match(button('3-2 휴대폰 연결 닫기').textContent, /닫기/)
    assert.doesNotMatch(button('3-2 휴대폰 연결 닫기').textContent, /연결 끊고/)
    timers.tick(1000)
    await flush()
    assert.equal(root.querySelector('[role="dialog"]'), null)
    assert.equal(root.querySelector('#sm-drawer'), null)
    assert.equal(shadow.activeElement, button('ScreenMate 메뉴 열기'))
    assert.equal(root.querySelector('.sm-phone-notice[role="status"]').textContent, '휴대폰이 연결됐어요. 휴대폰에 말해 보세요')
    assert.ok(!calls.some(({ payload }) => payload.action === 'close'))
    timers.tick(3999)
    await flush()
    assert.ok(root.querySelector('.sm-phone-notice'))
    assert.ok(calls.filter(({ payload }) => payload.action === 'poll').length >= 2)
    timers.tick(1)
    await flush()
    assert.equal(root.querySelector('.sm-phone-notice'), null)
    items = [{ id: 1, text: '8번 클릭' }]
    timers.tick(1000)
    await flush()
    assert.deepEqual(executed, [{ action: 'OPEN', target: '8' }])
    timers.tick(1000)
    await flush()
    assert.deepEqual(executed, [{ action: 'OPEN', target: '8' }])
    assert.equal(calls.filter(({ payload }) => payload.action === 'poll').at(-1).payload.after, 1)
    assert.equal(root.querySelector('.sm-phone-notice'), null)
    assert.ok(!calls.some(({ payload }) => payload.action === 'close'))
    await click('ScreenMate 메뉴 열기')
    assert.equal(button('3 휴대폰 연결 끊기').textContent, '3휴대폰 연결 끊기')
    await click('3 휴대폰 연결 끊기')
    assert.deepEqual(calls.at(-1).payload, { action: 'close', id: 36 })
    const count = calls.length
    timers.tick(5000)
    await flush()
    assert.equal(calls.length, count)
  })

  await t.test('연결과 함께 온 명령은 한 번만 실행하고 종료·재연결·제거 시 안내 타이머를 정리한다', async () => {
    for (const ending of ['disconnect', 'expired', 'unmount']) {
      executed.length = 0
      let expired = false
      await mount(({ payload }) => {
        if (payload.action === 'create') return { data: session(37) }
        if (payload.action === 'poll') return expired ? { status: 410 } : { data: { status: 'connected', items: [{ id: 2, text: '9번 클릭' }] } }
        return { ok: true }
      })
      await click('3 휴대폰 연결 QR 열기')
      timers.tick(1000)
      await flush()
      assert.equal(root.querySelector('[role="dialog"]'), null)
      assert.deepEqual(executed, [{ action: 'OPEN', target: '9' }])
      assert.ok(root.querySelector('.sm-phone-notice'))
      assert.ok(!calls.some(({ payload }) => payload.action === 'close'))
      if (ending === 'disconnect') {
        await click('ScreenMate 메뉴 열기')
        await click('3 휴대폰 연결 끊기')
        assert.equal(root.querySelector('.sm-phone-notice'), null)
        await click('3 휴대폰 연결 QR 열기')
        timers.tick(1000)
        await flush()
        assert.ok(root.querySelector('.sm-phone-notice'))
        timers.tick(3000)
        await flush()
        assert.ok(root.querySelector('.sm-phone-notice'))
        timers.tick(1000)
        await flush()
        assert.equal(root.querySelector('.sm-phone-notice'), null)
        app.unmount(); app = null
      } else if (ending === 'expired') {
        expired = true
        timers.tick(1000)
        await flush()
      } else {
        app.unmount(); app = null
      }
      assert.equal(root.querySelector('.sm-phone-notice'), null)
      const count = calls.length
      timers.tick(5000)
      await flush()
      assert.equal(calls.length, count)
    }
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
      assert.equal(root.querySelector('.sm-qr').style.display, 'none')
      assert.equal(!!root.querySelector('[aria-label="QR 다시 만들기"]'), status !== 401)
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
      ['1 쉬운 화면 켜기', '2 요약 듣기', '3 휴대폰 연결 QR 열기', '4 말로 질문하기'])
    menuSettings.value = null
    await flush()
    assert.equal(root.querySelector('.sm-drawer'), null)
  })
})
