<script setup>
import { onUnmounted, ref } from 'vue'
import { useRoute } from 'vue-router'
import client from '../api/client.js'
import { useAuthStore } from '../stores/auth.js'
import { encodeWav } from '../../../extension/src/shared/encode-wav.js'

const code = useRoute().params.code
const auth = useAuthStore()
const username = ref('')
const password = ref('')
const dictatedText = ref('')
const session = ref(null)
const status = ref('')
const pcOnly = ref(false)
const busy = ref(false)
const recording = ref(false)
const autoAsk = ref(false)
const query = ref('')
const answer = ref('')
const answerError = ref('')
let requestRevision = 0
let audioRevision = 0
let audioUrl
let player
const answering = ref(false)
const results = ref([])
let phoneToken
const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition
const keyboardHint = '입력칸을 누르고 키보드의 마이크로 말한 뒤 PC에 보내기를 누르세요.'
let recognition
let recorder
let stream
let timer
let pollTimer
let generation = 0
const endpoint = '/voice-sessions/'
const base = code && location.protocol === 'https:' ? '/api' : (import.meta.env.VITE_API_BASE_URL || 'http://127.0.0.1:8000/api').replace(/\/$/, '')

function message(error, fallback) {
  return error.response?.data?.detail || error.message || fallback
}

async function phoneRequest(path, options) {
  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), 30000)
  let response, data
  try {
    response = await fetch(base + endpoint + path, { ...options, signal: controller.signal })
    data = await response.json()
  } catch {
    throw new Error('연결 상태를 확인할 수 없어요. 다시 보내기 전에 PC에서 처리됐는지 확인해 주세요.')
  } finally {
    clearTimeout(timeout)
  }
  if ([403, 404, 410].includes(response.status)) {
    phoneToken = null
    session.value = null
    throw new Error('연결이 끝났어요. PC에서 새 QR을 만들어 다시 찍어 주세요.')
  }
  if (!response.ok) throw new Error(data.detail || '휴대폰을 연결할 수 없어요.')
  return data
}

async function discardSession(id) {
  if (id) await client.delete(endpoint + id + '/', { timeout: 8000 }).catch(() => {})
}

async function close() {
  ++generation
  clearTimeout(pollTimer)
  const id = session.value?.id
  session.value = null
  resetResponse()
  query.value = ''
  await discardSession(id)
}

async function signIn() {
  busy.value = true
  try {
    await auth.login(username.value, password.value)
    status.value = '로그인했어요. 연결 QR을 만들 수 있어요.'
  } catch {
    status.value = '로그인하지 못했어요. 계정과 비밀번호를 확인해 주세요.'
  } finally {
    password.value = ''
    busy.value = false
  }
}

async function sendDictation() {
  if (busy.value || !session.value || !dictatedText.value.trim()) return
  busy.value = true
  try {
    await phoneRequest(session.value.id + '/utterances/', {
      method: 'POST', body: JSON.stringify({ text: dictatedText.value }),
      headers: { 'Content-Type': 'application/json', 'X-ScreenMate-Phone-Token': phoneToken },
    })
    dictatedText.value = ''
    status.value = 'PC에 보냈어요.'
  } catch (error) {
    status.value = error.message
  } finally {
    busy.value = false
  }
}


async function create() {
  if (busy.value) return
  busy.value = true
  const closing = close()
  const current = generation
  try {
    await closing
    if (current !== generation) return
    const { data } = await client.post(endpoint, null, { timeout: 30000 })
    if (current !== generation) {
      await discardSession(data.id)
      return
    }
    session.value = data
    pcOnly.value = ['localhost', '127.0.0.1', '[::1]'].includes(new URL(data.pair_url).hostname)
    status.value = pcOnly.value ? '' : '휴대폰 기본 카메라로 QR에 비춰 주세요.'
    poll(data.id, 0, current)
  } catch (error) {
    status.value = message(error, 'QR을 만들 수 없어요.')
  } finally {
    busy.value = false
  }
}

async function poll(id, after, current) {
  try {
    const { data } = await client.get(endpoint + id + '/utterances/', { params: { after }, timeout: 10000 })
    if (current !== generation) return
    if (!after && (!pcOnly.value || data.status === 'connected')) status.value = data.status === 'connected' ? '휴대폰이 연결됐어요. 휴대폰에서 말해 주세요.' : '휴대폰 기본 카메라로 QR에 비춰 주세요.'
    const last = data.items.at(-1)
    if (Number.isSafeInteger(last?.id) && last.id > after && typeof last.text === 'string' && last.text.trim()) {
      after = last.id
      query.value = last.text
      status.value = 'PC 질문 입력창에 옮겼어요.'
      if (autoAsk.value) void ask()
      else resetResponse()
    }
  } catch (error) {
    if (current !== generation) return
    status.value = message(error, '연결 상태를 확인할 수 없어요.')
    if ([401, 404, 410].includes(error.response?.status)) {
      session.value = null
      return
    }
  }
  pollTimer = setTimeout(() => poll(id, after, current), 1000)
}

function guide() {
  if (!window.speechSynthesis || window.speechSynthesis.speaking) return
  const line = new SpeechSynthesisUtterance('큐알이에요. 마우스를 큐알 밖으로 옮겨 주세요. 휴대폰 카메라에 큐알이 보이게 비춘 뒤, 화면에 나타나는 링크를 누르세요.')
  line.lang = 'ko-KR'
  window.speechSynthesis.speak(line)
}

// 검색, 질문, 휴대폰 입력 중 마지막 요청만 결과를 표시한다.
function resetResponse() {
  ++requestRevision
  stopReading()
  answering.value = false
  answer.value = answerError.value = ''
  results.value = []
  return requestRevision
}

async function ask() {
  if (!query.value.trim()) return
  const question = query.value.trim()
  query.value = ''
  const current = resetResponse()
  status.value = ''
  answering.value = true
  try {
    const { data } = await client.post('/answers/', { text: question }, { timeout: 18000 })
    if (current === requestRevision) answer.value = data.answer
  } catch (error) {
    if (current === requestRevision) answerError.value = message(error, 'AI 답변을 받지 못했어요.')
  } finally {
    if (current === requestRevision) answering.value = false
  }
}


function stopReading() {
  window.speechSynthesis?.cancel()
  ++audioRevision
  player?.pause()
  player = undefined
  if (audioUrl) URL.revokeObjectURL(audioUrl)
  audioUrl = undefined
}

async function readAnswer() {
  stopReading()
  const current = audioRevision
  try {
    const { data } = await client.post('/speech/', { text: answer.value }, {
      responseType: 'blob', timeout: 20000,
    })
    if (current !== audioRevision) return
    audioUrl = URL.createObjectURL(data)
    player = new Audio(audioUrl)
    player.addEventListener('ended', stopReading, { once: true })
    await player.play()
  } catch {
    if (current !== audioRevision) return
    stopReading()
    if (!window.speechSynthesis) {
      status.value = '답변 음성을 재생하지 못했어요.'
      return
    }
    const line = new SpeechSynthesisUtterance(answer.value)
    line.lang = 'ko-KR'
    line.onerror = () => { if (current + 1 === audioRevision) status.value = '한국어 음성을 확인해 주세요.' }
    window.speechSynthesis.speak(line)
  }
}


async function search() {
  if (!query.value.trim()) return
  const searchText = query.value.trim().slice(0, 200)
  query.value = ''
  const current = resetResponse()
  status.value = ''
  try {
    const { data } = await client.get('/search/', { params: { query: searchText }, timeout: 15000 })
    if (current !== requestRevision) return
    results.value = data.items
    status.value = data.items.length ? '검색 결과가 나왔어요.' : '검색 결과가 없어요.'
  } catch (error) {
    if (current === requestRevision) status.value = message(error, '검색할 수 없어요.')
  }
}

async function pair() {
  if (busy.value || session.value) return
  busy.value = true
  try {
    const data = await phoneRequest(encodeURIComponent(code) + '/', {
      method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ status: 'connected' }),
    })
    phoneToken = data.phone_token
    session.value = data
    status.value = data.whisper || Recognition ? '연결됐어요. 말하기 시작을 누르세요.' : keyboardHint
  } catch (error) {
    status.value = error.message
  } finally {
    busy.value = false
  }
}

function releaseMicrophone() {
  clearTimeout(timer)
  stream?.getTracks().forEach(track => track.stop())
  stream = null
  recorder = null
  recording.value = false
}

function startDictation() {
  const active = new Recognition()
  recognition = active
  active.lang = 'ko-KR'
  active.interimResults = true
  dictatedText.value = ''
  let result = ''
  let failed = false
  active.onresult = event => {
    if (recognition !== active || failed) return
    result = Array.from(event.results, item => item[0].transcript).join(' ').trim()
    dictatedText.value = result.slice(0, 300)
  }
  active.onerror = event => {
    if (recognition !== active) return
    failed = true
    status.value = (event.error === 'not-allowed' ? '마이크 권한을 허용해 주세요. ' : '음성 인식이 어려워요. ') + keyboardHint
  }
  active.onend = () => {
    if (recognition !== active) return
    clearTimeout(timer)
    recognition = null
    busy.value = recording.value = false
    if (!failed) status.value = result ? '글을 확인하고 PC에 보내기를 누르세요.' : '말소리를 듣지 못했어요. ' + keyboardHint
  }
  active.start()
  recording.value = true
  status.value = '듣고 있어요. 한국어로 말해 주세요.'
  timer = setTimeout(finish, 15000)
}

function finish() {
  if (recognition) recognition.stop()
  if (recorder?.state === 'recording') recorder.stop()
}

async function start() {
  if (busy.value || !session.value) return
  busy.value = true
  const current = generation
  try {
    if (!session.value.whisper) return startDictation()
    if (!navigator.mediaDevices?.getUserMedia) throw new Error('마이크를 쓰려면 휴대폰에서 HTTPS 주소를 열어 주세요.')
    const microphone = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1 } })
    if (current !== generation) {
      microphone.getTracks().forEach(track => track.stop())
      return
    }
    stream = microphone
    recorder = new MediaRecorder(stream)
    const active = recorder
    const chunks = []
    active.ondataavailable = event => { if (event.data.size) chunks.push(event.data) }
    active.onerror = () => {
      if (recorder !== active) return
      releaseMicrophone()
      busy.value = false
      status.value = '녹음할 수 없어요. 다시 시도해 주세요.'
    }
    active.onstop = async () => {
      if (recorder !== active) return
      releaseMicrophone()
      status.value = '말씀하신 내용을 글로 바꾸고 있어요.'
      try {
        const wav = await encodeWav(chunks, active.mimeType)
        if (current !== generation || !session.value) return
        const form = new FormData()
        form.append('audio', new Blob([wav], { type: 'audio/wav' }), 'speech.wav')
        await phoneRequest(session.value.id + '/utterances/', {
          method: 'POST', body: form, headers: { 'X-ScreenMate-Phone-Token': phoneToken },
        })
        status.value = 'PC에 보냈어요.'
      } catch (error) {
        status.value = error.message
      } finally {
        busy.value = false
      }
    }
    active.start()
    recording.value = true
    status.value = '궁금한 내용을 말해 주세요.'
    timer = setTimeout(finish, 15000)
  } catch (error) {
    releaseMicrophone()
    busy.value = false
    recognition = null
    status.value = !session.value.whisper ? keyboardHint : error.name === 'NotAllowedError' ? '휴대폰 브라우저의 마이크 권한을 허용해 주세요.' : error.message
  }
}

onUnmounted(() => {
  ++requestRevision
  stopReading()
  if (code) {
    ++generation
    const active = recognition
    recognition = null
    active?.abort()
    releaseMicrophone()
  } else {
    void close()
  }
})
</script>

<template>
  <section class="remote">
    <template v-if="code">
      <h1>휴대폰으로 말하기</h1>
      <p>보낸 문장은 PC 계정에 저장돼요. 개인정보는 말하지 마세요.</p>
      <button v-if="!session" :disabled="busy" @click="pair">PC에 연결하기</button>
      <template v-else>
        <template v-if="session.whisper || Recognition">
          <p v-if="session.whisper">녹음은 GMS Whisper에서 글로 바뀌고 PC에 자동 전송돼요.</p>
          <p v-else>브라우저 음성 인식을 사용해요. 음성이 브라우저 제공사에 전송될 수 있어요. 글을 확인한 뒤 PC에 보내세요.</p>
          <button :disabled="busy" @click="start">말하기 시작</button>
          <button :disabled="!recording" @click="finish">말하기 끝내기</button>
        </template>
        <form @submit.prevent="sendDictation">
          <label for="phone-dictation">인식한 글 확인 또는 키보드 마이크로 입력</label>
          <input id="phone-dictation" v-model="dictatedText" :readonly="busy" maxlength="300" required>
          <button type="submit" :disabled="busy || !dictatedText.trim()">PC에 보내기</button>
        </form>
      </template>
    </template>
    <template v-else>
      <h1>휴대폰 마이크로 질문하기</h1>
      <form v-if="!auth.isLoggedIn" @submit.prevent="signIn">
        <label for="remote-username">아이디</label>
        <input id="remote-username" v-model="username" autocomplete="username" required>
        <label for="remote-password">비밀번호</label>
        <input id="remote-password" v-model="password" type="password" autocomplete="current-password" required>
        <button type="submit" :disabled="busy">로그인</button>
      </form>
      <label v-if="auth.isLoggedIn"><input type="checkbox" v-model="autoAsk"> 휴대폰 문장으로 AI에 자동 질문하기 (크레딧 사용)</label>
      <button v-if="auth.isLoggedIn" :disabled="busy" @click="create">{{ session ? '새 QR 만들기' : '연결 QR 만들기' }}</button>
      <template v-if="session">
        <button @click="close(); status = '연결을 종료했어요.'">연결 끊기</button>
        <p v-if="pcOnly" role="alert">이 주소는 PC에서만 열려요. 휴대폰을 연결하려면 배포된 HTTPS 사이트에서 로그인한 뒤 QR을 새로 만드세요.</p>
        <button v-else class="qr" type="button" aria-label="휴대폰 연결 QR 안내 듣기" @mouseenter="guide" @focus="guide" @click="guide">
          <img :src="session.qr_image" width="240" height="240" alt="휴대폰 기본 카메라로 비출 연결 QR">
        </button>
        <p v-if="!pcOnly">휴대폰 기본 카메라에 QR이 보이게 비춘 뒤 화면에 뜨는 링크를 누르세요.</p>
      </template>
      <form @submit.prevent="ask">
        <label for="phone-search">궁금한 내용을 입력하거나 말해 주세요</label>
        <input id="phone-search" autocomplete="off" v-model="query" maxlength="1000" required>
        <button type="submit" :disabled="answering">{{ answering ? '답변을 만들고 있어요' : 'AI에게 질문하기' }}</button>
        <button type="button" @click="search">다음에서 검색</button>
      </form>
      <p v-if="answer" role="status" class="answer">{{ answer }}</p>
      <p v-if="answerError" role="status">{{ answerError }}</p>
      <button v-if="answer" type="button" @click="readAnswer">답변 듣기</button>
      <button v-if="answer" type="button" @click="stopReading">읽기 멈추기</button>
      <ul v-if="results.length">
        <li v-for="item in results" :key="item.url"><a :href="item.url">{{ item.title }}</a><p>{{ item.description }}</p></li>
      </ul>
    </template>
    <p role="status">{{ status }}</p>
  </section>
</template>

<style scoped>
.remote { max-width: 48rem; margin: 2rem auto; padding: 1rem; font-size: 1.25rem; }
.remote { min-width: 0; width: 100%; box-sizing: border-box; overflow-wrap: anywhere; }
.remote form { display: grid; grid-template-columns: minmax(0, 1fr); gap: .65rem; margin-block: 1rem; }
.remote h1 { font-size: clamp(1.5rem, 6vw, 2rem); }
button, input { min-width: 0; max-width: 100%; box-sizing: border-box; padding: .55rem; border: 2px solid currentColor; border-radius: .55rem; }
.remote button { color: white; background: #105444; }
.remote button:disabled { background: #455761; }
.remote button.qr { background: white; }
.remote input[type=checkbox] { min-height: auto; width: 24px; height: 24px; vertical-align: middle; }
.remote img { max-width: 100%; height: auto; }
button, input { font: inherit; min-height: 48px; margin: .25rem 0; }
.qr { display: block; padding: .5rem; background: white; border: 2px solid #252525; }
.qr img { display: block; }
.answer { white-space: pre-wrap; }
:focus-visible { outline: 3px solid #0058b0; outline-offset: 3px; }
</style>
