const MAX_AGE = 10 * 60 * 1000

// 화면 표시 확인 전의 답변은 메모리에만 두고, 확인된 대화만 세션 저장소에 남긴다.
export function createTalkHandler(storage, post, now = Date.now) {
  const states = new Map()
  const writes = new Map()
  const key = tab => 'sm_talk_' + tab
  const tabOf = sender => Number.isSafeInteger(sender?.tab?.id) && sender.tab.id >= 0
    ? sender.tab.id : null
  const ownerOf = sender => sender.documentId ?? sender.url ?? ''

  function serial(tab, operation) {
    const result = (writes.get(tab) ?? Promise.resolve()).then(operation)
    const tail = result.catch(() => {})
    writes.set(tab, tail)
    void tail.then(() => { if (writes.get(tab) === tail) writes.delete(tab) })
    return result
  }

  function stateFor(tab) {
    if (!states.has(tab)) states.set(tab, { loaded: false, history: [], updated: 0, pending: null })
    return states.get(tab)
  }

  async function load(tab, state) {
    if (!state.loaded) {
      const saved = await storage.get(key(tab)).catch(() => ({}))
      const value = saved[key(tab)]
      if (Array.isArray(value?.history) && Number.isFinite(value.updated)) {
        state.history = value.history.slice(-3).filter(item => typeof item?.question === 'string' &&
          typeof item.answer === 'string').map(({ question, answer }) => ({ question, answer }))
        state.updated = value.updated
      }
      state.loaded = true
    }
    if (now() - state.updated >= MAX_AGE) {
      state.history = []
      state.updated = 0
      await storage.remove(key(tab)).catch(() => {})
    }
  }

  function cancel(sender) {
    const tab = tabOf(sender)
    if (tab !== null) {
      const state = stateFor(tab)
      // 이전 문서가 늦게 닫혀도 새 문서의 질문은 취소하지 않는다.
      if (state.pending?.owner === ownerOf(sender)) state.pending = null
    }
    return { ok: true }
  }

  function clear(tab) {
    // 저장 작업보다 먼저 세대를 바꿔, 진행 중인 응답과 표시 확인을 모두 무효화한다.
    states.delete(tab)
    return serial(tab, () => storage.remove(key(tab)).catch(() => {}))
  }

  async function ask(payload, sender) {
    const tab = tabOf(sender)
    if (tab === null) return { error: '질문할 탭을 확인해 주세요.' }
    const state = stateFor(tab)
    const pending = { id: crypto.randomUUID(), owner: ownerOf(sender), question: payload.question }
    state.pending = pending
    const active = () => states.get(tab) === state && state.pending === pending
    const body = await serial(tab, async () => {
      await load(tab, state)
      return { text: payload.question, history: state.history.map(item => ({ ...item })) }
    })
    if (!active()) return { cancelled: true }
    if (payload.page && Array.isArray(payload.page.blocks) && payload.page.blocks.length) {
      body.page = { title: payload.page.title, blocks: payload.page.blocks }
    }
    try {
      const response = await post('/answers/', body, 18000)
      const data = await response.json()
      if (!active()) return { cancelled: true }
      if (!response.ok || typeof data.answer !== 'string' || !data.answer.trim() || data.answer.length > 1000) {
        state.pending = null
        return { error: data.detail ?? 'AI 답변을 받지 못했어요.' }
      }
      pending.answer = data.answer
      return { data, talkId: pending.id }
    } catch {
      if (!active()) return { cancelled: true }
      state.pending = null
      return { error: 'ScreenMate 서버 연결을 확인해 주세요.' }
    }
  }

  async function acknowledge(payload, sender) {
    const tab = tabOf(sender)
    if (tab === null) return { ok: false }
    return serial(tab, async () => {
      const state = states.get(tab)
      const pending = state?.pending
      if (!pending?.answer || pending.id !== payload.displayedAnswer || pending.owner !== ownerOf(sender)) {
        return { ok: false }
      }
      await load(tab, state)
      if (states.get(tab) !== state || state.pending !== pending) return { ok: false }
      state.pending = null
      state.history = [...state.history, { question: pending.question, answer: pending.answer }].slice(-3)
      state.updated = now()
      await storage.set({ [key(tab)]: { history: state.history, updated: state.updated } }).catch(() => {})
      return { ok: true }
    })
  }

  return { ask, cancel, acknowledge, clear }
}
