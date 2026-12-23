import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { MESSAGE_TYPES } from '../shared/messages.js'

test('background의 질문 다듬기 메시지를 기존 답변·검색과 분리한다', async t => {
  const listeners = []
  const previousChrome = globalThis.chrome
  const previousRequest = globalThis.screenmateTestPost
  const calls = []
  let response = { ok: true, json: async () => ({ query: '서울 날씨' }) }
  globalThis.screenmateTestPost = async (...args) => { calls.push(args); return response }
  const session = new Map()
  const removed = []
  globalThis.chrome = {
    tabs: { onRemoved: { addListener: listener => removed.push(listener) } },
    storage: { session: {
      get: async key => ({ [key]: session.get(key) }),
      set: async entries => Object.entries(entries).forEach(([key, value]) => session.set(key, value)),
      remove: async key => session.delete(key),
    } },
    runtime: { onMessage: { addListener: listener => listeners.push(listener) } },
    commands: { onCommand: { addListener() {} } },
  }
  t.after(() => {
    if (previousChrome === undefined) delete globalThis.chrome
    else globalThis.chrome = previousChrome
    if (previousRequest === undefined) delete globalThis.screenmateTestPost
    else globalThis.screenmateTestPost = previousRequest
  })
  const url = new URL('./index.js', import.meta.url)
  // 외부 I/O와 무관한 시작 등록만 제외하고 실제 메시지 처리기를 실행한다.
  let source = await readFile(url, 'utf8')
  source = source.replace("import './sync.js'", '').replace("import './recommend.js'", '')
    .replace("import { assistRequest, postAssist } from './api.js'",
      'const assistRequest = globalThis.screenmateTestPost; const postAssist = globalThis.screenmateTestPost')
    .replace(/from\s+['"]([^'"]+)['"]/g, (_, path) => `from ${JSON.stringify(new URL(path, url).href)}`)
  await import(`data:text/javascript;base64,${Buffer.from(source).toString('base64')}`)
  const resume = (id, payload) => new Promise(resolve => {
    for (const listener of listeners) listener({ type: MESSAGE_TYPES.SET_MODE, payload }, { tab: { id }, frameId: 0 }, resolve)
  })
  await resume(1, { remember: true })
  assert.equal((await resume(2, { restore: true })).restore, false)
  assert.equal((await resume(1, { restore: true })).restore, true)
  assert.equal((await resume(1, { restore: true })).restore, false)
  const send = (payload, sender = { tab: { id: 1 }, frameId: 0 }) => new Promise(resolve => {
    let handled = false
    for (const listener of listeners) {
      if (listener({ type: MESSAGE_TYPES.SPEECH_TEXT, payload }, sender, resolve)) handled = true
    }
    assert.equal(handled, true)
  })
  assert.deepEqual(await send({ refine: '   ' }), { error: '궁금한 내용을 입력해 주세요.' })
  assert.equal(calls.length, 0)
  assert.deepEqual(await send({ refine: '  오늘 날씨  ' }), { data: { query: '서울 날씨' } })
  assert.deepEqual(calls.at(-1), ['/search-query/', { text: '오늘 날씨' }])
  await send({ refine: '  ' + '가'.repeat(301) + '  ' })
  assert.equal(calls.at(-1)[1].text, '가'.repeat(300))
  response = { ok: false, json: async () => ({ detail: '검색할 내용을 다시 말해 주세요.' }) }
  assert.deepEqual(await send({ refine: '???' }), { error: '검색할 내용을 다시 말해 주세요.' })
  response = { ok: true, json: async () => ({ answer: '기존 답변' }) }
  const first = await send({ question: '기존 질문' })
  assert.deepEqual(first.data, { answer: '기존 답변' })
  assert.equal(typeof first.talkId, 'string')
  assert.equal(calls.at(-1)[0], '/answers/')
  assert.deepEqual(calls.at(-1)[1], { text: '기존 질문', history: [] })
  const page = { title: '신청 안내', blocks: [{ type: 'paragraph', text: '오늘 마감' }],
    url: 'https://example.test/private', inputs: [{ value: '비밀' }], actions: [{ id: 'a1' }] }
  const shown = await send({ question: '여기는 무슨 사이트야?', page })
  assert.deepEqual(calls.at(-1)[1], { text: '여기는 무슨 사이트야?', history: [], page: { title: page.title, blocks: page.blocks } })
  assert.equal((await send({ displayedAnswer: shown.talkId })).ok, true)
  await send({ question: '응' })
  assert.deepEqual(calls.at(-1)[1].history, [{ question: '여기는 무슨 사이트야?', answer: '기존 답변' }])
  await send({ recordAction: 'BACK' })
  assert.equal(session.get('sm_talk_1').history.length, 1)

  const phone = (tab, payload) => new Promise(resolve => {
    for (const listener of listeners) listener({ type: MESSAGE_TYPES.PHONE_PAIR, payload }, { tab: { id: tab }, frameId: 0 }, resolve)
  })
  response = { ok: true, json: async () => ({ id: 41 }) }
  await phone(1, { action: 'create', tabId: 2 })
  assert.equal(session.has('sm_talk_1'), false)
  response = { ok: true, json: async () => ({ status: 'connected', items: [{ id: 9, text: '3번 클릭' }] }) }
  await phone(1, { action: 'poll', id: 41 })
  assert.deepEqual(await phone(2, { action: 'resume', tabId: 1 }), { data: null })
  assert.deepEqual(await phone(1, { action: 'resume' }), { data: { id: 41, after: 9 } })
  for (const listener of removed) listener(1)
  assert.deepEqual(await phone(1, { action: 'resume' }), { data: null })

  await t.test('신경망 음성 우선·로컬 전용·실패 대체와 늦은 음성 취소', async () => {
    const speech = []
    let stopCount = 0
    let contexts = []
    const offscreen = []
    chrome.storage.local = { get: async () => ({}) }
    chrome.runtime.getURL = path => 'chrome-extension://test/' + path
    chrome.runtime.getContexts = async () => contexts
    chrome.runtime.sendMessage = async message => { offscreen.push(message.payload); return { ok: true } }
    chrome.offscreen = { createDocument: async () => { contexts = [{}] } }
    chrome.tts = {
      stop: () => { stopCount++ },
      getVoices: async () => [{ lang: 'ko-KR', remote: false, voiceName: '한국어' }],
      speak: (text, options) => { speech.push(text); options.onEvent({ type: 'end' }) },
    }
    const speak = payload => new Promise(resolve => {
      for (const listener of listeners) listener({ type: MESSAGE_TYPES.SPEAK, payload }, { tab: { id: 1 } }, resolve)
    })
    const audioResponse = { ok: true, headers: new Headers({ 'Content-Type': 'audio/mpeg' }), arrayBuffer: async () => new Uint8Array([1, 2]).buffer }
    response = audioResponse
    assert.equal((await speak({ text: 'AI 답변' })).ok, true)
    assert.equal(calls.at(-1)[0], '/speech/')
    assert.ok(offscreen.at(-1).audio)
    assert.equal(speech.length, 0)
    const requests = calls.length
    assert.equal((await speak({ text: '기기 문장', localOnly: true })).ok, true)
    assert.equal(calls.length, requests)
    assert.deepEqual(speech, ['기기 문장'])
    assert.ok(offscreen.some(payload => payload.stop))
    response = { ok: false }
    assert.equal((await speak({ text: '서버 실패' })).fallback, true)
    assert.equal(speech.at(-1), '서버 실패')

    let release, entered
    const started = new Promise(resolve => { entered = resolve })
    globalThis.screenmateTestPost = async () => audioResponse
    // 모듈이 참조하는 요청 함수의 response를 지연 Promise로 바꾼다.
    response = new Promise(resolve => { release = resolve })
    chrome.storage.local.get = async () => { entered(); return {} }
    const old = speak({ text: '늦은 이전 답변' })
    await started
    // 요청이 서버에 도착할 때까지 마이크로태스크를 진행한다.
    for (let i = 0; i < 12; i++) await Promise.resolve()
    const count = offscreen.filter(payload => payload.audio).length
    await speak({ stop: true })
    release(audioResponse)
    assert.equal((await old).cancelled, true)
    assert.equal(offscreen.filter(payload => payload.audio).length, count)
    assert.ok(stopCount >= 5)
  })
})
