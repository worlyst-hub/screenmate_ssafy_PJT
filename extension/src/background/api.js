const base = (import.meta.env.VITE_API_BASE_URL || 'http://127.0.0.1:8000/api').replace(/\/$/, '')

export async function postAssist(path, body, timeout = 17000) {
  return assistRequest(path, { method: 'POST', body: JSON.stringify(body),
    headers: { 'Content-Type': 'application/json' } }, timeout)
}

export async function assistRequest(path, options = {}, timeout = 23000) {
  const { sm_token } = await chrome.storage.local.get('sm_token')
  return fetch(base + path, {
    ...options,
    headers: { ...options.headers, ...(sm_token ? { Authorization: 'Token ' + sm_token } : {}) },
    signal: AbortSignal.timeout(timeout),
  })
}

