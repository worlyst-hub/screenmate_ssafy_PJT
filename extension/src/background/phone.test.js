import test from 'node:test'
import assert from 'node:assert/strict'
import { phoneRequest, handlePhonePair } from './phone.js'
import * as phone from './phone.js'

const deferred = () => {
  let resolve
  const promise = new Promise(done => { resolve = done })
  return { promise, resolve }
}

function phoneHarness() {
  const saved = new Map()
  let nextId = 10
  let poll = async () => ({ ok: true, json: async () => ({ status: 'connected', items: [{ id: 4, text: '3번 클릭' }] }) })
  const paths = []
  const storage = {
    get: async key => ({ [key]: saved.get(key) }),
    set: async entries => { for (const [key, value] of Object.entries(entries)) saved.set(key, structuredClone(value)) },
    remove: async key => saved.delete(key),
  }
  const request = async (path, options) => {
    paths.push(path)
    if (options.method === 'POST') return { ok: true, json: async () => ({ id: nextId++, code: '비공개', qr_image: '그림' }) }
    if (options.method === 'DELETE') return { ok: true, status: 204 }
    return poll(path)
  }
  const handler = () => phone.createPhonePairHandler(storage, request, async () => {})
  return { saved, storage, paths, handler, setPoll: value => { poll = value } }
}
const fromTab = id => ({ tab: { id }, frameId: 0 })

test('탭별 연결과 읽은 위치를 저장하고 새 페이지·새 워커에서 중복 없이 이어받는다', async () => {
  const h = phoneHarness()
  let handler = h.handler()
  const id = (await handler.handle({ action: 'create' }, fromTab(1))).data.id
  assert.deepEqual(await handler.handle({ action: 'resume' }, fromTab(1)), { data: null })
  assert.equal(h.saved.size, 0)
  const first = await handler.handle({ action: 'poll', id, after: 0 }, fromTab(1))
  assert.equal(first.data.items.length, 1)
  assert.deepEqual([...h.saved.values()], [{ id, after: 4 }])
  handler = h.handler()
  assert.deepEqual(await handler.handle({ action: 'resume' }, fromTab(1)), { data: { id, after: 4 } })
  assert.deepEqual(await handler.handle({ action: 'resume', tabId: 1 }, fromTab(2)), { data: null })
  assert.equal((await handler.handle({ action: 'poll', id }, fromTab(2))).status, 410)
  const again = await handler.handle({ action: 'poll', id, after: 0 }, fromTab(1))
  assert.deepEqual(again.data.items, [])
  assert.match(h.paths.at(-1), /after=4$/)
  await handler.handle({ action: 'close', id }, fromTab(1))
  assert.deepEqual(await handler.handle({ action: 'resume' }, fromTab(1)), { data: null })
  assert.equal(h.saved.size, 0)
})

test('읽은 위치 저장이 끝나기 전에는 명령을 돌려주지 않고 저장 실패 시 전달하지 않는다', async () => {
  const h = phoneHarness()
  const handler = h.handler()
  const id = (await handler.handle({ action: 'create' }, fromTab(1))).data.id
  const entered = deferred()
  const writing = deferred()
  const original = h.storage.set
  h.storage.set = async entries => { entered.resolve(); await writing.promise; await original(entries) }
  let replied = false
  const pending = handler.handle({ action: 'poll', id }, fromTab(1)).then(result => { replied = true; return result })
  await entered.promise
  assert.equal(replied, false)
  writing.resolve()
  assert.equal((await pending).data.items[0].id, 4)
  h.storage.set = async () => { throw Error('저장 실패') }
  h.setPoll(async () => ({ ok: true, json: async () => ({ status: 'connected', items: [{ id: 5, text: '4번 클릭' }] }) }))
  await assert.rejects(handler.handle({ action: 'poll', id }, fromTab(1)))
  assert.deepEqual([...h.saved.values()], [{ id, after: 4 }])
})

test('이전 폴링이 늦게 끝나도 새 QR·종료·탭 닫기의 상태를 되살리지 않는다', async () => {
  for (const ending of ['create', 'close', 'remove']) {
    const h = phoneHarness()
    const handler = h.handler()
    const id = (await handler.handle({ action: 'create' }, fromTab(1))).data.id
    await handler.handle({ action: 'poll', id }, fromTab(1))
    const entered = deferred()
    const late = deferred()
    h.setPoll(() => { entered.resolve(); return late.promise })
    const pending = handler.handle({ action: 'poll', id }, fromTab(1))
    await entered.promise
    if (ending === 'remove') await handler.removeTab(1)
    else await handler.handle({ action: ending, id }, fromTab(1))
    late.resolve({ ok: true, json: async () => ({ status: 'connected', items: [{ id: 9, text: '9번 클릭' }] }) })
    assert.equal((await pending).status, 410)
    assert.equal(h.saved.size, 0)
    assert.deepEqual(await handler.handle({ action: 'resume' }, fromTab(1)), { data: null })
  }
})

test('서버 종료 상태는 저장을 지우고 일시적인 오류는 연결을 유지한다', async () => {
  for (const status of [401, 404, 410, 503]) {
    const h = phoneHarness()
    const handler = h.handler()
    const id = (await handler.handle({ action: 'create' }, fromTab(1))).data.id
    await handler.handle({ action: 'poll', id }, fromTab(1))
    h.setPoll(async () => ({ ok: false, status, json: async () => ({}) }))
    assert.equal((await handler.handle({ action: 'poll', id }, fromTab(1))).status, status)
    assert.equal(h.saved.size, status === 503 ? 1 : 0)
  }
})

test('동시에 도착한 폴링은 명령을 한 번만 전달하고 읽은 위치를 뒤로 돌리지 않는다', async () => {
  const h = phoneHarness()
  const handler = h.handler()
  const id = (await handler.handle({ action: 'create' }, fromTab(1))).data.id
  const results = await Promise.all([
    handler.handle({ action: 'poll', id }, fromTab(1)),
    handler.handle({ action: 'poll', id }, fromTab(1)),
  ])
  assert.equal(results.flatMap(result => result.data.items).length, 1)
  assert.deepEqual([...h.saved.values()], [{ id, after: 4 }])
})

test('이전 연결의 늦은 오류와 종료 요청이 이미 연결된 새 세션을 지우지 않는다', async () => {
  const h = phoneHarness()
  const handler = h.handler()
  const first = (await handler.handle({ action: 'create' }, fromTab(1))).data.id
  await handler.handle({ action: 'poll', id: first }, fromTab(1))
  const late = deferred()
  const entered = deferred()
  h.setPoll(() => { entered.resolve(); return late.promise })
  const pending = handler.handle({ action: 'poll', id: first }, fromTab(1))
  await entered.promise
  const second = (await handler.handle({ action: 'create' }, fromTab(1))).data.id
  h.setPoll(async () => ({ ok: true, json: async () => ({ status: 'connected', items: [] }) }))
  await handler.handle({ action: 'poll', id: second }, fromTab(1))
  late.resolve({ ok: false, status: 410, json: async () => ({}) })
  assert.equal((await pending).status, 410)
  await handler.handle({ action: 'close', id: first }, fromTab(1))
  assert.deepEqual(await handler.handle({ action: 'resume' }, fromTab(1)), { data: { id: second, after: 0 } })
  assert.deepEqual([...h.saved.values()], [{ id: second, after: 0 }])
})

test('휴대폰 메시지를 생성·폴링·삭제 요청으로 변환한다', () => {
  for (const payload of [undefined, {}, { action: 'create' }]) {
    assert.deepEqual(phoneRequest(payload), { path: '/voice-sessions/', method: 'POST' })
  }
  assert.deepEqual(phoneRequest({ action: 'poll', id: 12 }), { path: '/voice-sessions/12/utterances/?after=0', method: 'GET' })
  assert.deepEqual(phoneRequest({ action: 'poll', id: 12, after: 34 }), { path: '/voice-sessions/12/utterances/?after=34', method: 'GET' })
  assert.deepEqual(phoneRequest({ action: 'close', id: 12 }), { path: '/voice-sessions/12/', method: 'DELETE' })
  assert.equal(phoneRequest({ action: 'open-web' }), null)
})

test('허용하지 않은 동작과 잘못된 번호로 API를 호출하지 않는다', async () => {
  for (const payload of [
    { action: 'unknown' }, { action: 'poll' }, { action: 'close', id: '../users' },
    { action: 'poll', id: 0 }, { action: 'poll', id: 1.5 },
    { action: 'poll', id: 1, after: -1 }, { action: 'poll', id: 1, after: '1&other=2' },
  ]) {
    const result = await handlePhonePair(payload, () => assert.fail('요청하면 안 됩니다'))
    assert.equal(result.status, 400)
  }
})

test('생성·폴링 응답과 종료 상태 코드를 메뉴로 전달한다', async () => {
  const data = { status: 'connected', items: [{ id: 3, text: '날씨' }] }
  assert.deepEqual(await handlePhonePair({ action: 'poll', id: 1 }, async (path, options) => {
    assert.equal(path, '/voice-sessions/1/utterances/?after=0')
    assert.deepEqual(options, { method: 'GET' })
    return { ok: true, json: async () => data }
  }), { data })
  for (const status of [401, 404, 410]) {
    assert.deepEqual(await handlePhonePair({}, async () => ({ ok: false, status, json: async () => ({ detail: '연결 종료' }) })),
      { error: '연결 종료', status })
  }
  const result = await handlePhonePair({}, async () => ({ ok: false, status: 401, json: async () => { throw Error() } }))
  assert.equal(result.status, 401)
})

test('삭제는 본문 없는 204와 연결 실패를 허용하고 웹 열기는 API를 호출하지 않는다', async () => {
  assert.deepEqual(await handlePhonePair({ action: 'close', id: 1 }, async () => ({ status: 204 })), { ok: true })
  assert.deepEqual(await handlePhonePair({ action: 'close', id: 1 }, async () => { throw Error() }), { ok: true })
  let opened = 0
  assert.deepEqual(await handlePhonePair({ action: 'open-web' }, () => assert.fail(), async () => { opened++ }), { ok: true })
  assert.equal(opened, 1)
})

test('QR 재발급 전 상태 검사와 느린 서버를 구분한다', async () => {
  const health = await handlePhonePair({action:'health'}, async (path, options) => {
    assert.equal(path, '/health/')
    assert.equal(options.method, 'GET')
    return {ok:true, json:async () => ({status:'ok'})}
  })
  assert.equal(health.data.status, 'ok')
  assert.equal((await handlePhonePair({}, async () => { throw new DOMException('slow','TimeoutError') })).status,408)
  assert.equal((await handlePhonePair({}, async () => ({ok:true, json:async () => { throw Error() }}))).status,503)
})
