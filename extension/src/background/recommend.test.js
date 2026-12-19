import test from 'node:test'
import assert from 'node:assert/strict'
import { createRecommendationService } from './recommend.js'
import { createMessage, MESSAGE_TYPES } from '../shared/messages.js'

const event = () => ({ listeners: [], addListener(fn) { this.listeners.push(fn) }, removeListener() {} })
const items = [{ id: 'a3', label: '통합검색', reason: '이 페이지 이용자 90%가 누른 기능이에요' }]
const payload = { url: 'https://example.test/', actions: [{ id: 'a3', no: 3, label: '통합검색', kind: 'button' }] }
const response = (body = items, ok = true) => ({ ok, json: async () => body })
const log = createMessage(MESSAGE_TYPES.ACTION_LOG, {
  url: 'https://example.test/', action_label: '통합검색', topic: 'news', was_recommended: true,
})
const recommendation = createMessage(MESSAGE_TYPES.RECOMMEND, payload)
const sender = { tab: { id: 1 } }

function setup({ token, post = async () => response() } = {}) {
  let time = 0
  const requests = []
  const chromeApi = {
    storage: { local: { get: async () => ({ sm_token: token }) }, onChanged: event() },
    runtime: { onMessage: event() }, tabs: { onRemoved: event() },
  }
  const service = createRecommendationService({ chromeApi, now: () => time, post: (...args) => {
    requests.push(args)
    return post(...args)
  } })
  return { ...service, chromeApi, requests, advance: ms => { time += ms } }
}

test('비로그인 기록은 요청하지 않고 로그인 기록은 본문 그대로 POST한다', async () => {
  const anonymous = setup()
  assert.deepEqual(await anonymous.handle(log, sender), { ok: false, signedIn: false })
  assert.equal(anonymous.requests.length, 0)
  const signedIn = setup({ token: '가짜 토큰' })
  assert.deepEqual(await signedIn.handle(log, sender), { ok: true })
  assert.deepEqual(signedIn.requests, [['/action-logs/', log.payload]])
})

test('익명 추천도 요청하며 탭별 같은 주소·목록을 1분간 캐시한다', async () => {
  const service = setup()
  assert.deepEqual(await service.handle(recommendation, sender), { ok: true, items })
  service.advance(59999)
  assert.deepEqual(await service.handle(recommendation, sender), { ok: true, items })
  assert.equal(service.requests.length, 1)
  service.advance(1)
  await service.handle(recommendation, sender)
  await service.handle(recommendation, { tab: { id: 2 } })
  await service.handle(createMessage(MESSAGE_TYPES.RECOMMEND, { ...payload, url: 'https://example.test/next' }), sender)
  await service.handle(createMessage(MESSAGE_TYPES.RECOMMEND, { ...payload, actions: [] }), sender)
  assert.equal(service.requests.length, 5)
  assert.deepEqual(service.requests[0], ['/function-recommendations/', payload, 3000])
})

test('수집 중 동시 요청을 하나로 합친다', async () => {
  let finish
  const service = setup({ post: () => new Promise(resolve => { finish = resolve }) })
  const first = service.handle(recommendation, sender)
  const second = service.handle(recommendation, sender)
  await Promise.resolve()
  assert.equal(service.requests.length, 1)
  finish(response())
  assert.deepEqual(await Promise.all([first, second]), [{ ok: true, items }, { ok: true, items }])
})

test('서버 요청이나 JSON 읽기가 3초를 넘으면 실패하고 늦은 결과로 바뀌지 않는다', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  for (const stage of ['요청', '본문']) {
    let finish
    const gate = new Promise(resolve => { finish = resolve })
    const service = setup({ post: () => stage === '요청' ? gate : { ok: true, json: () => gate } })
    const pending = service.handle(recommendation, sender)
    await Promise.resolve()
    t.mock.timers.tick(3000)
    assert.deepEqual(await pending, { ok: false })
    finish(stage === '요청' ? response() : items)
    assert.deepEqual(await service.handle(recommendation, sender), { ok: false })
    assert.equal(service.requests.length, 1, '서버 중지 때 반복 수집으로 재요청하지 않는다')
  }
})

test('네트워크·HTTP·JSON 실패는 예외 없이 응답한다', async () => {
  for (const post of [
    async () => { throw new Error('연결 실패') }, async () => response(null, false),
  ]) {
    const service = setup({ token: '가짜 토큰', post })
    assert.deepEqual(await service.handle(log, sender), { ok: false })
    assert.deepEqual(await service.handle(recommendation, sender), { ok: false })
  }
  for (const post of [
    async () => ({ ok: true, json: async () => { throw new Error('JSON 실패') } }),
    async () => response({ unexpected: true }),
  ]) assert.deepEqual(await setup({ post }).handle(recommendation, sender), { ok: false })
})

test('메시지 두 종류만 수신하고 계정 변경·탭 닫힘 때 캐시를 비운다', async t => {
  const previous = globalThis.chrome
  const service = setup()
  globalThis.chrome = service.chromeApi
  t.after(() => { if (previous) globalThis.chrome = previous; else delete globalThis.chrome })
  service.register()
  const listener = service.chromeApi.runtime.onMessage.listeners[0]
  let called = false
  assert.equal(listener(createMessage(MESSAGE_TYPES.SPEAK, {}), sender, () => { called = true }), undefined)
  assert.equal(called, false)
  const result = await new Promise(resolve => {
    assert.equal(listener(recommendation, sender, resolve), true)
  })
  assert.deepEqual(result, { ok: true, items })
  service.chromeApi.storage.onChanged.listeners[0]({ sm_token: {} }, 'local')
  await service.handle(recommendation, sender)
  service.chromeApi.tabs.onRemoved.listeners[0](1)
  await service.handle(recommendation, sender)
  assert.equal(service.requests.length, 3)
})

test('계정 변경 전 시작한 추천의 늦은 응답은 버린다', async t => {
  let finish
  const service = setup({ post: () => new Promise(resolve => { finish = resolve }) })
  const previous = globalThis.chrome
  globalThis.chrome = service.chromeApi
  t.after(() => { if (previous) globalThis.chrome = previous; else delete globalThis.chrome })
  service.register()
  const pending = service.handle(recommendation, sender)
  await Promise.resolve()
  service.chromeApi.storage.onChanged.listeners[0]({ sm_token: {} }, 'local')
  finish(response())
  assert.deepEqual(await pending, { ok: false })
})
