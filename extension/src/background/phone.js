// 메시지 입력을 API 경로로 바꿀 때 세션 번호와 읽은 위치를 검증한다.
export function phoneRequest(payload = {}) {
  const action = payload?.action ?? 'create'
  if (action === 'health') return { path: '/health/', method: 'GET' }
  if (action === 'create') return { path: '/voice-sessions/', method: 'POST' }
  if (action === 'open-web') return null
  if (!['poll', 'close'].includes(action) || !Number.isSafeInteger(payload?.id) || payload.id < 1) {
    throw new Error('휴대폰 연결 번호를 확인해 주세요.')
  }
  const path = `/voice-sessions/${payload.id}/`
  if (action === 'close') return { path, method: 'DELETE' }
  const after = payload.after ?? 0
  if (!Number.isSafeInteger(after) || after < 0) throw new Error('휴대폰 메시지 위치를 확인해 주세요.')
  return { path: `${path}utterances/?${new URLSearchParams({ after })}`, method: 'GET' }
}

export async function handlePhonePair(payload, request, openWeb) {
  let spec
  try {
    spec = phoneRequest(payload)
  } catch (error) {
    return { error: error.message, status: 400 }
  }
  try {
    if (!spec) {
      await openWeb()
      return { ok: true }
    }
    const response = await request(spec.path, { method: spec.method })
    if (spec.method === 'DELETE') return { ok: true }
    const data = await response.json().catch(() => ({}))
    if (spec.path === '/health/' && data?.status !== 'ok') {
      return { error: '서버가 아직 준비되지 않았어요.', status: 503 }
    }
    if (response.ok && spec.method === 'POST' && !Number.isSafeInteger(data?.id)) {
      return { error: '서버 준비 중이에요. 잠시 뒤 QR을 다시 만들어 주세요.', status: 503 }
    }
    return response.ok ? { data } : {
      error: data.detail ?? '휴대폰 연결 상태를 확인할 수 없어요.', status: response.status,
    }
  } catch (error) {
    if (spec?.method !== 'DELETE' && error.name === 'TimeoutError') {
      return { error: '서버 응답이 늦어지고 있어요.', status: 408 }
    }
    // 창을 닫는 동작은 연결 종료 요청의 성공 여부와 관계없이 마친다.
    if (spec?.method === 'DELETE') return { ok: true }
    return { error: import.meta.env?.VITE_SITE_BUILD === 'true'
      ? '배포 서버에 연결할 수 없어요. 인터넷 연결과 서버 상태를 확인해 주세요.'
      : '로컬 서버에 연결할 수 없어요. Django를 실행하거나 배포용 확장을 설치해 주세요.' }
  }
}

// 네트워크 응답을 기다리는 동안에는 잠그지 않고, 탭별 상태 읽기·쓰기만 순서대로 처리한다.
export function createPhonePairHandler(storage, request, openWeb, clearTalk = async () => {}) {
  const states = new Map()
  const writes = new Map()
  const key = tab => 'sm_phone_' + tab
  const ended = () => ({ error: '휴대폰 연결이 끝났어요. 다시 연결해 주세요.', status: 410 })

  function serial(tab, operation) {
    const result = (writes.get(tab) ?? Promise.resolve()).then(operation)
    const tail = result.then(() => {}, () => {})
    writes.set(tab, tail)
    void tail.then(() => { if (writes.get(tab) === tail) writes.delete(tab) })
    return result
  }

  async function load(tab) {
    if (!states.has(tab)) {
      const saved = (await storage.get(key(tab)))[key(tab)]
      const valid = Number.isSafeInteger(saved?.id) && saved.id > 0 &&
        Number.isSafeInteger(saved.after) && saved.after >= 0
      states.set(tab, valid ? { id: saved.id, after: saved.after, connected: true } : { id: null })
    }
    return states.get(tab)
  }

  async function clear(tab) {
    states.set(tab, { id: null })
    await clearTalk(tab)
    await storage.remove(key(tab))
  }

  async function handle(payload, sender) {
    const action = payload?.action ?? 'create'
    if (['health', 'open-web'].includes(action)) return handlePhonePair(payload, request, openWeb)
    const tab = sender?.tab?.id
    if (!Number.isSafeInteger(tab) || tab < 0 || sender.frameId !== 0) {
      return { error: '휴대폰을 연결할 탭을 확인해 주세요.', status: 400 }
    }
    if (action === 'resume') return serial(tab, async () => {
      const state = await load(tab)
      return { data: state.connected ? { id: state.id, after: state.after } : null }
    })
    try { phoneRequest(payload) }
    catch (error) { return { error: error.message, status: 400 } }

    if (action === 'create') {
      const state = await serial(tab, async () => {
        await clear(tab)
        return states.get(tab)
      })
      const result = await handlePhonePair(payload, request, openWeb)
      const accepted = await serial(tab, () => {
        if (states.get(tab) !== state) return false
        if (result.data) Object.assign(state, { id: result.data.id, after: 0, connected: false })
        return true
      })
      if (!accepted && result.data?.id) {
        await handlePhonePair({ action: 'close', id: result.data.id }, request, openWeb)
      }
      return accepted ? result : ended()
    }

    if (action === 'close') {
      const matched = await serial(tab, async () => {
        const state = await load(tab)
        if (state.id !== payload.id) return false
        await clear(tab)
        return true
      })
      return matched ? handlePhonePair(payload, request, openWeb) : { ok: true }
    }

    const pending = await serial(tab, async () => {
      const state = await load(tab)
      return state.id === payload.id ? { state, after: state.after } : null
    })
    if (!pending) return ended()
    const result = await handlePhonePair({ ...payload, after: pending.after }, request, openWeb)
    return serial(tab, async () => {
      const state = pending.state
      // 새 QR, 연결 종료, 탭 닫기 뒤 도착한 이전 응답은 저장도 실행도 하지 않는다.
      if (states.get(tab) !== state) return ended()
      if ([401, 404, 410].includes(result.status)) await clear(tab)
      if (!result.data || result.data.status !== 'connected') return result
      const items = (Array.isArray(result.data.items) ? result.data.items : [])
        .filter(item => Number.isSafeInteger(item?.id) && item.id > state.after)
        .sort((a, b) => a.id - b.id)
      const after = items.at(-1)?.id ?? state.after
      // 저장 실패 시 응답을 전달하지 않아, 명령 실행보다 저장 완료가 항상 앞선다.
      await storage.set({ [key(tab)]: { id: state.id, after } })
      Object.assign(state, { after, connected: true })
      return { data: { ...result.data, items } }
    })
  }

  return {
    handle,
    removeTab: tab => serial(tab, async () => {
      await clear(tab)
      states.delete(tab)
    }),
  }
}
