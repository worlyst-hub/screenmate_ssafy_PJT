import { MESSAGE_TYPES, receiveMessage } from '../shared/messages.js'

// 테스트에서는 요청 함수를 주입하고, 확장에서는 기존 API 클라이언트를 그대로 쓴다.
const requestRecommendation = async (...args) => (await import('./api.js')).postAssist(...args)

export function createRecommendationService({
  chromeApi = globalThis.chrome, post = requestRecommendation, now = Date.now,
} = {}) {
  const cache = new Map()
  let revision = 0

  async function recommend(payload, sender) {
    const tabId = sender?.tab?.id
    const key = JSON.stringify(payload)
    const previous = cache.get(tabId)
    if (Number.isInteger(tabId) && previous?.key === key && previous.expires > now()) return previous.promise
    const startedRevision = revision
    const entry = { key, expires: now() + 60000 }
    // 저장소 조회와 JSON 읽기까지 포함해 3초 안에 응답한다.
    let timer
    const work = Promise.resolve().then(async () => {
      const response = await post('/function-recommendations/', payload, 3000)
      if (!response.ok) return { ok: false }
      const body = await response.json()
      return Array.isArray(body) ? { ok: true, items: body } : { ok: false }
    }).catch(() => ({ ok: false }))
    entry.promise = Promise.race([work, new Promise(resolve => {
      timer = setTimeout(() => resolve({ ok: false }), 3000)
    })]).then(result => startedRevision === revision ? result : { ok: false })
      .finally(() => { clearTimeout(timer) })
    if (Number.isInteger(tabId)) cache.set(tabId, entry)
    return entry.promise
  }

  async function handle(message, sender) {
    try {
      if (message.type === MESSAGE_TYPES.ACTION_LOG) {
        const { sm_token } = await chromeApi.storage.local.get('sm_token')
        if (!sm_token) return { ok: false, signedIn: false }
        const response = await post('/action-logs/', message.payload)
        return { ok: response.ok }
      }
      if (message.type === MESSAGE_TYPES.RECOMMEND) return await recommend(message.payload, sender)
    } catch { /* 요청 정보나 오류 원문을 로그에 남기지 않는다. */ }
    return { ok: false }
  }

  function register() {
    receiveMessage((message, sender, sendResponse) => {
      void handle(message, sender).then(sendResponse)
      return true
    }, [MESSAGE_TYPES.ACTION_LOG, MESSAGE_TYPES.RECOMMEND])
    chromeApi.tabs?.onRemoved?.addListener(tabId => { cache.delete(tabId) })
    chromeApi.storage.onChanged?.addListener((changes, area) => {
      if (area !== 'local' || !changes.sm_token) return
      revision += 1
      cache.clear()
    })
  }
  return { handle, register }
}

if (globalThis.chrome?.runtime?.onMessage) createRecommendationService().register()
