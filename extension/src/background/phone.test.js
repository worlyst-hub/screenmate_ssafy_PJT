import test from 'node:test'
import assert from 'node:assert/strict'
import { phoneRequest, handlePhonePair } from './phone.js'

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
