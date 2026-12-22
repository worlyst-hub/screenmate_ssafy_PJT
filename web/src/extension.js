import { MESSAGE_TYPES, createMessage } from '../../extension/src/shared/messages.js'

export const EXTENSION_ID = import.meta.env.VITE_EXTENSION_ID || 'ceaagahmpfpgkahpmjckpieclecnooei'

export function notifyExtension(payload) {
  const runtime = window.chrome?.runtime
  if (!runtime?.sendMessage) return Promise.resolve({ ok: false })
  return new Promise(resolve => {
    let finished = false
    const finish = result => {
      if (finished) return
      finished = true
      clearTimeout(timer)
      resolve(result)
    }
    const timer = setTimeout(() => finish({ ok: false }), 1500)
    try {
      runtime.sendMessage(EXTENSION_ID, createMessage(MESSAGE_TYPES.SETTINGS_UPDATED, payload), response => {
        // 시간이 지난 콜백에서도 lastError를 읽어 Chrome 오류 로그를 남기지 않는다.
        const error = runtime.lastError
        finish(!error && response?.ok === true
          ? { ok: true, signedIn: response.signedIn === true, version: response.version } : { ok: false })
      })
    } catch {
      finish({ ok: false })
    }
  })
}

export const notifySettingsUpdated = () => notifyExtension({})
export const connectExtension = token => notifyExtension({ token })
export const disconnectExtension = () => notifyExtension({ token: null })
