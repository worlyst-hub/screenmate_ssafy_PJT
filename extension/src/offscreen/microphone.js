import { encodeWav } from '../shared/encode-wav.js'
import { MESSAGE_TYPES, sendMessage } from '../shared/messages.js'
import './microphone.css'

const record = document.querySelector('#record')
const finish = document.querySelector('#send')
const status = document.querySelector('#status')
const sourceTab = Number(new URLSearchParams(location.search).get('tab'))
let recorder
let timer

record.onclick = async () => {
  if (recorder) return
  record.disabled = true
  let stream
  try {
    stream = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1 } })
    const active = new MediaRecorder(stream)
    const chunks = []
    active.ondataavailable = event => { if (event.data.size) chunks.push(event.data) }
    active.onerror = () => {
      clearTimeout(timer)
      stream.getTracks().forEach(track => track.stop())
      if (recorder === active) recorder = undefined
      record.disabled = false
      finish.disabled = true
      status.textContent = '녹음 중 문제가 생겼어요. 다시 말해 주세요.'
    }
    active.onstop = async () => {
      if (recorder !== active) return
      clearTimeout(timer)
      stream.getTracks().forEach(track => track.stop())
      recorder = undefined
      finish.disabled = true
      status.textContent = '말씀하신 내용을 글로 바꾸고 있어요.'
      try {
        const bytes = await encodeWav(chunks, active.mimeType)
        let binary = ''
        for (const byte of bytes) binary += String.fromCharCode(byte)
        const wav = btoa(binary)
        const result = await sendMessage(MESSAGE_TYPES.SPEECH_TEXT, { wav, sourceTab })
        if (!result?.ok) throw new Error(result?.error ?? '원래 페이지에 검색어를 보내지 못했어요.')
        status.textContent = '검색어를 보냈어요.'
        window.close()
      } catch (error) {
        status.textContent = error.message
        record.disabled = false
      }
    }
    active.start()
    recorder = active
    finish.disabled = false
    status.textContent = '지금 말해 주세요. 다 말하면 말하기 끝내기를 누르세요.'
    timer = setTimeout(() => {
      if (active.state === 'recording') active.stop()
    }, 15000)
  } catch {
    stream?.getTracks().forEach(track => track.stop())
    record.disabled = false
    status.textContent = '마이크를 열 수 없어요. Chrome 마이크 권한을 확인해 주세요.'
  }
}
finish.onclick = () => {
  if (recorder?.state === 'recording') recorder.stop()
}
