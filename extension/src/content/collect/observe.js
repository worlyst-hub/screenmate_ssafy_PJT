const historyListeners = new WeakMap()

function watchHistory(win, listener) {
  let state = historyListeners.get(win)
  if (!state) {
    const original = win.history.pushState
    const listeners = new Set()
    function pushState(...args) {
      const result = original.apply(this, args)
      for (const notify of listeners) notify()
      return result
    }
    state = { original, pushState, listeners }
    historyListeners.set(win, state)
    win.history.pushState = pushState
  }
  state.listeners.add(listener)
  return () => {
    state.listeners.delete(listener)
    if (state.listeners.size) return
    if (win.history.pushState === state.pushState) win.history.pushState = state.original
    historyListeners.delete(win)
  }
}

function insideHost(node) {
  const el = node.nodeType === 1 ? node : node.parentElement
  return Boolean(el?.closest('#screenmate-root'))
}

export function observePage(doc, onChange, { delay = 500 } = {}) {
  const win = doc.defaultView
  let timer = null
  let stopped = false
  const schedule = () => {
    if (stopped) return
    win.clearTimeout(timer)
    timer = win.setTimeout(() => {
      timer = null
      if (!stopped) onChange()
    }, delay)
  }
  const observer = new win.MutationObserver(records => {
    const changed = records.some(record => {
      if (insideHost(record.target)) return false
      if (record.type === 'characterData') return true
      return [...record.addedNodes, ...record.removedNodes].some(node => !insideHost(node))
    })
    if (changed) schedule()
  })
  observer.observe(doc.documentElement, {
    childList: true,
    subtree: true,
    characterData: true,
  })
  win.addEventListener('popstate', schedule)
  win.addEventListener('hashchange', schedule)
  const stopHistory = watchHistory(win, schedule)

  return () => {
    stopped = true
    observer.disconnect()
    win.clearTimeout(timer)
    win.removeEventListener('popstate', schedule)
    win.removeEventListener('hashchange', schedule)
    stopHistory()
  }
}
