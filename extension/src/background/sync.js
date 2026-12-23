import { MESSAGE_TYPES } from '../shared/messages.js'

const CACHE_KEYS = ['sm_token', 'sm_settings', 'sm_interests']
const ALARM_NAME = 'screenmate-settings-refresh'

// API 모듈은 Vite 환경에서 읽는다. 테스트는 같은 동기화에 가짜 요청을 전달한다.
const requestSettings = async path => (await import('./api.js')).assistRequest(path)

export function createSettingsSync({
  chromeApi = globalThis.chrome,
  request = requestSettings,
  webOrigin = import.meta.env?.VITE_SCREENMATE_WEB_ORIGIN || 'http://localhost:5173',
} = {}) {
  const storage = chromeApi.storage.local
  let revision = 0
  let storageQueue = Promise.resolve()
  const pending = new Map()

  // 저장소 읽기·쓰기는 순서대로, 서버 요청은 밖에서 실행해 로그아웃을 막지 않는다.
  function withStorage(operation) {
    const result = storageQueue.then(operation)
    storageQueue = result.catch(() => {})
    return result
  }

  async function fetchSettings(token, version) {
    try {
      const responses = await Promise.allSettled([
        request('/users/me/settings/'), request('/users/me/interests/'),
      ])
      const unauthorized = responses.some(result => result.status === 'fulfilled' && result.value.status === 401)
      if (unauthorized) {
        return withStorage(async () => {
          if (version !== revision) return { ok: false }
          revision += 1
          await storage.remove(CACHE_KEYS)
          return { ok: true, signedIn: false }
        })
      }
      if (responses.some(result => result.status === 'rejected' || !result.value.ok)) {
        return { ok: false, signedIn: true }
      }
      const [settings, interests] = await Promise.all(responses.map(result => result.value.json()))
      if (!settings || typeof settings !== 'object' || Array.isArray(settings)
        || !['auto', 'manual'].includes(interests?.mode) || !Array.isArray(interests.topics)) {
        return { ok: false, signedIn: true }
      }
      return withStorage(async () => {
        const { sm_token } = await storage.get('sm_token')
        if (version !== revision || sm_token !== token) return { ok: false }
        await storage.set({ sm_settings: settings,
          sm_interests: { mode: interests.mode, topics: interests.topics } })
        return { ok: true, signedIn: true }
      })
    } catch {
      // 서버가 꺼져 있거나 응답을 읽지 못해도 마지막 설정을 보존한다.
      return { ok: false }
    }
  }

  async function refresh() {
    const { token, version } = await withStorage(async () => ({
      token: (await storage.get('sm_token')).sm_token, version: revision,
    }))
    if (!token) return { ok: true, signedIn: false }
    if (!pending.has(version)) {
      const operation = fetchSettings(token, version).finally(() => pending.delete(version))
      pending.set(version, operation)
    }
    return pending.get(version)
  }

  async function handleExternal(message, sender) {
    let origin
    try { origin = sender.origin ?? new URL(sender.url).origin } catch { return { ok: false } }
    if (!(origin === webOrigin || (webOrigin === 'http://localhost:5173' && origin === 'http://127.0.0.1:5173'))
      || message?.type !== MESSAGE_TYPES.SETTINGS_UPDATED) return { ok: false }
    const payload = message.payload ?? {}
    if (typeof payload !== 'object' || Array.isArray(payload)) return { ok: false }
    if (payload.checkVersion === true) return { ok: true, version: chromeApi.runtime.getManifest().version }
    if (Object.hasOwn(payload, 'token')) {
      const token = payload.token
      if (token !== null && (typeof token !== 'string' || token.length < 1 || token.length > 40 || /[^a-zA-Z0-9]/.test(token))) {
        return { ok: false }
      }
      await withStorage(async () => {
        const { sm_token } = await storage.get('sm_token')
        if (token === null || token !== sm_token) {
          revision += 1
          await storage.remove(CACHE_KEYS)
          if (token !== null) await storage.set({ sm_token: token })
        }
      })
      if (token === null) return { ok: true, signedIn: false }
    }
    return refresh()
  }

  function register() {
    chromeApi.runtime.onMessageExternal.addListener((message, sender, reply) => {
      handleExternal(message, sender).then(reply, () => reply({ ok: false }))
      return true
    })
    const ensureAlarm = async () => {
      if (!await chromeApi.alarms.get(ALARM_NAME)) {
        await chromeApi.alarms.create(ALARM_NAME, { periodInMinutes: 30 })
      }
    }
    const start = () => { void ensureAlarm().catch(() => {}); void refresh().catch(() => {}) }
    chromeApi.runtime.onStartup.addListener(start)
    chromeApi.runtime.onInstalled.addListener(start)
    chromeApi.alarms.onAlarm.addListener(alarm => {
      if (alarm.name === ALARM_NAME) void refresh().catch(() => {})
    })
    // 서비스 워커가 다시 시작될 때 사라진 알람도 복구한다.
    void ensureAlarm().catch(() => {})
  }

  return { refresh, handleExternal, register }
}

if (globalThis.chrome?.runtime?.onMessageExternal) createSettingsSync().register()
