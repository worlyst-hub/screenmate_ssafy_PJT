import test from 'node:test'
import assert from 'node:assert/strict'
import { createSettingsSync } from './sync.js'
import { createMessage, MESSAGE_TYPES } from '../shared/messages.js'

const sender = { origin: 'http://localhost:5173' }
const message = payload => createMessage(MESSAGE_TYPES.SETTINGS_UPDATED, payload)
const settings = { font_scale: 1.6, high_contrast: true, default_mode: 'badge',
  tts_rate: 1.2, auto_read: true, menu_side: 'left', menu_open: true,
  menu_buttons: ['easy', 'summary'], phone_enabled: true }
const interests = { mode: 'manual', topics: ['news', 'health'], pinned: ['health'], choices: [] }
const response = (body, status = 200) => ({ status, ok: status === 200, json: async () => structuredClone(body) })
const success = async path => response(path.endsWith('/settings/') ? settings : interests)
const event = () => ({ listeners: [], addListener(listener) { this.listeners.push(listener) } })
const deferred = () => {
  let resolve
  const promise = new Promise(done => { resolve = done })
  return { promise, resolve }
}

function setup(initial = {}, request = success, webOrigin) {
  const data = structuredClone(initial)
  const requests = []
  const alarms = new Map()
  const chromeApi = {
    storage: { local: {
      async get(keys) {
        return Object.fromEntries((Array.isArray(keys) ? keys : [keys]).map(key => [key, structuredClone(data[key])]))
      },
      async set(values) { Object.assign(data, structuredClone(values)) },
      async remove(keys) { for (const key of keys) delete data[key] },
    } },
    runtime: { onMessageExternal: event(), onStartup: event(), onInstalled: event() },
    alarms: { onAlarm: event(), async get(name) { return alarms.get(name) },
      async create(name, options) { alarms.set(name, { name, ...options }) } },
  }
  const sync = createSettingsSync({ chromeApi, webOrigin, request: path => {
    requests.push(path)
    return request(path)
  } })
  return { ...sync, data, requests, chromeApi, alarms }
}

test('허용한 출처의 로그인은 토큰과 설정, 관심사 두 필드만 저장한다', async () => {
  for (const from of [sender, { origin: 'http://127.0.0.1:5173' }, { url: 'http://localhost:5173/settings' }]) {
    const sync = setup()
    assert.deepEqual(await sync.handleExternal(message({ token: 'testToken123' }), from), { ok: true, signedIn: true })
    assert.deepEqual(sync.data, { sm_token: 'testToken123', sm_settings: settings,
      sm_interests: { mode: 'manual', topics: ['news', 'health'] } })
    assert.deepEqual(sync.requests, ['/users/me/settings/', '/users/me/interests/'])
  }
})

test('다른 출처·불투명 출처·메시지 종류는 저장하거나 요청하지 않는다', async () => {
  const sync = setup()
  for (const from of [
    { origin: 'https://example.com' }, { origin: 'http://localhost:51730' },
    { origin: 'http://localhost:5173.example.com' }, { url: '잘못된 주소' }, {},
    { origin: 'null', url: 'http://localhost:5173/settings' },
    { origin: 'https://example.com', url: 'http://localhost:5173/settings' },
  ]) assert.deepEqual(await sync.handleExternal(message({ token: 'testToken' }), from), { ok: false })
  assert.deepEqual(await sync.handleExternal(createMessage(MESSAGE_TYPES.SPEAK, {}), sender), { ok: false })
  assert.deepEqual(sync.data, {})
  assert.equal(sync.requests.length, 0)
})

test('설정한 웹 origin을 사용하고 기본 localhost는 추가로 허용하지 않는다', async () => {
  const sync = setup({}, success, 'https://screenmate.example')
  assert.deepEqual(await sync.handleExternal(message({ token: 'testToken' }), sender), { ok: false })
  assert.equal((await sync.handleExternal(message({ token: 'testToken' }), { origin: 'https://screenmate.example' })).ok, true)
})

test('공백·특수문자·빈 문자열·40자 초과·문자열 아닌 토큰은 거절한다', async () => {
  const sync = setup({ sm_token: 'original' })
  for (const token of ['', ' ', 'abc def', 'abc!', 'abc\n', '가나다', 'a'.repeat(41), 123, false, {}, undefined]) {
    assert.deepEqual(await sync.handleExternal(message({ token }), sender), { ok: false })
  }
  for (const payload of ['token', [], 123]) {
    assert.deepEqual(await sync.handleExternal(message(payload), sender), { ok: false })
  }
  assert.deepEqual(sync.data, { sm_token: 'original' })
  assert.equal(sync.requests.length, 0)
  assert.equal((await sync.handleExternal(message({ token: 'a'.repeat(40) }), sender)).ok, true)
})

test('token null은 세 값만 지우고 서버 요청 없이 로그아웃한다', async () => {
  const sync = setup({ sm_token: 'testToken', sm_settings: settings, sm_interests: interests, unrelated: true })
  assert.deepEqual(await sync.handleExternal(message({ token: null }), sender), { ok: true, signedIn: false })
  assert.deepEqual(sync.data, { unrelated: true })
  assert.equal(sync.requests.length, 0)
})

test('토큰 없는 알림은 현재 토큰으로 갱신하고 비로그인 때는 요청하지 않는다', async () => {
  const sync = setup({ sm_token: 'testToken' })
  assert.deepEqual(await sync.handleExternal(message({}), sender), { ok: true, signedIn: true })
  assert.equal(sync.data.sm_token, 'testToken')
  const signedOut = setup()
  assert.deepEqual(await signedOut.refresh(), { ok: true, signedIn: false })
  assert.equal(signedOut.requests.length, 0)
})

test('어느 API든 401이면 다른 요청의 네트워크 실패와 무관하게 세 값을 지운다', async () => {
  for (const failedPath of ['/users/me/settings/', '/users/me/interests/']) {
    const sync = setup({ sm_token: 'testToken', sm_settings: settings, sm_interests: interests }, async path => {
      if (path === failedPath) return response(null, 401)
      throw new Error('연결 실패')
    })
    assert.deepEqual(await sync.refresh(), { ok: true, signedIn: false })
    assert.deepEqual(sync.data, {})
  }
})

test('네트워크·서버·JSON 오류에는 두 캐시를 모두 그대로 보존한다', async () => {
  const original = { sm_token: 'testToken', sm_settings: { font_scale: 1.2 }, sm_interests: { mode: 'auto', topics: ['sports'] } }
  for (const failure of [
    async () => { throw new Error('연결 실패') },
    async () => response(null, 500),
    async () => ({ status: 200, ok: true, json: async () => { throw new Error('잘못된 JSON') } }),
  ]) {
    const sync = setup(original, path => path.endsWith('/interests/') ? failure() : success(path))
    assert.equal((await sync.refresh()).ok, false)
    assert.deepEqual(sync.data, original)
  }
})

test('동시 갱신은 하나로 합치고 완료 후에는 다시 요청한다', async () => {
  const gate = deferred()
  const started = deferred()
  const sync = setup({ sm_token: 'testToken' }, async path => {
    started.resolve()
    await gate.promise
    return success(path)
  })
  const first = sync.refresh()
  await started.promise
  const second = sync.refresh()
  gate.resolve()
  assert.deepEqual(await Promise.all([first, second]), [{ ok: true, signedIn: true }, { ok: true, signedIn: true }])
  assert.equal(sync.requests.length, 2)
  await sync.refresh()
  assert.equal(sync.requests.length, 4)
})

test('갱신 중 로그아웃하면 늦은 응답으로 토큰·설정이 되살아나지 않는다', async () => {
  const gate = deferred(), started = deferred()
  const sync = setup({ sm_token: 'oldToken', sm_settings: settings }, async path => {
    started.resolve()
    await gate.promise
    return success(path)
  })
  const refreshing = sync.refresh()
  await started.promise
  await sync.handleExternal(message({ token: null }), sender)
  assert.deepEqual(sync.data, {})
  gate.resolve()
  assert.equal((await refreshing).ok, false)
  assert.deepEqual(sync.data, {})
})

test('계정 변경 후 도착한 이전 계정의 성공·401 응답은 무시한다', async () => {
  for (const oldStatus of [200, 401]) {
    const gate = deferred(), started = deferred()
    let calls = 0
    const sync = setup({ sm_token: 'oldToken', sm_settings: { font_scale: 1.1 } }, async path => {
      if (++calls <= 2) {
        started.resolve()
        await gate.promise
        return response(path.endsWith('/settings/') ? { font_scale: 1.1 } : interests, oldStatus)
      }
      return success(path)
    })
    const oldRefresh = sync.refresh()
    await started.promise
    assert.equal((await sync.handleExternal(message({ token: 'newToken' }), sender)).ok, true)
    gate.resolve()
    assert.equal((await oldRefresh).ok, false)
    assert.equal(sync.data.sm_token, 'newToken')
    assert.deepEqual(sync.data.sm_settings, settings)
  }
})

test('새 계정의 서버가 꺼져 있으면 이전 계정 캐시는 공유하지 않는다', async () => {
  const sync = setup({ sm_token: 'oldToken', sm_settings: settings, sm_interests: interests }, async () => {
    throw new Error('연결 실패')
  })
  assert.equal((await sync.handleExternal(message({ token: 'newToken' }), sender)).ok, false)
  assert.deepEqual(sync.data, { sm_token: 'newToken' })
})

test('외부 응답 채널·시작·설치·30분 알람을 등록한다', async () => {
  const sync = setup({ sm_token: 'testToken' })
  sync.register()
  await new Promise(resolve => setImmediate(resolve))
  const [alarm] = sync.alarms.values()
  assert.equal(alarm.periodInMinutes, 30)
  const listener = sync.chromeApi.runtime.onMessageExternal.listeners[0]
  const result = await new Promise(resolve => {
    assert.equal(listener(message({}), sender, resolve), true)
  })
  assert.deepEqual(result, { ok: true, signedIn: true })
  for (const trigger of [
    sync.chromeApi.runtime.onStartup.listeners[0],
    sync.chromeApi.runtime.onInstalled.listeners[0],
    () => sync.chromeApi.alarms.onAlarm.listeners[0](alarm),
  ]) {
    const before = sync.requests.length
    trigger()
    await new Promise(resolve => setImmediate(resolve))
    assert.equal(sync.requests.length, before + 2)
  }
  const before = sync.requests.length
  sync.chromeApi.alarms.onAlarm.listeners[0]({ name: 'other-alarm' })
  await new Promise(resolve => setImmediate(resolve))
  assert.equal(sync.requests.length, before)
})
