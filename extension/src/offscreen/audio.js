import { MESSAGE_TYPES, receiveMessage } from '../shared/messages.js'

let generation = 0
let stopAudio

receiveMessage(({ payload }, _sender, reply) => {
  if (!payload?.offscreen) return
  const current = ++generation
  stopAudio?.()
  if (payload.stop) {
    reply({ ok: true })
    return
  }
  play(payload.audio, current, payload.rate).then(reply, () => reply({ ok: false }))
  return true
}, [MESSAGE_TYPES.SPEAK])

async function play(text, current, rate = 1) {
  if (typeof text !== 'string') return { ok: false }
  const bytes = Uint8Array.from(atob(text), character => character.charCodeAt(0))
  const blob = new Blob([bytes], { type: 'audio/mpeg' })
  if (current !== generation) return { cancelled: true }
  const url = URL.createObjectURL(blob)
  const audio = new Audio(url)
  audio.playbackRate = rate
  return new Promise(resolve => {
    function finish(result) {
      stopAudio = undefined
      audio.onended = null
      audio.onerror = null
      URL.revokeObjectURL(url)
      resolve(result)
    }
    stopAudio = () => {
      audio.pause()
      finish({ cancelled: true })
    }
    audio.onended = () => finish({ ok: true })
    audio.onerror = () => finish({ ok: false })
    audio.play().catch(() => {
      if (current === generation) finish({ ok: false })
    })
  })
}

