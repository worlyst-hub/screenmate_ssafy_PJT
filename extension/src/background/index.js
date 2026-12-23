import './sync.js'
import './recommend.js'
import { MESSAGE_TYPES, receiveMessage, sendMessage, sendToTab } from '../shared/messages.js'
import { validatePageModel } from '../shared/schema.js'
import { assistRequest, postAssist } from './api.js'
import { createPhonePairHandler } from './phone.js'
import { createTalkHandler } from './talk.js'

const offscreenPath = 'src/offscreen/index.html'
const microphonePath = 'src/offscreen/microphone.html'
let creatingOffscreen
let speechRevision = 0
const talk = createTalkHandler(chrome.storage.session, postAssist)

async function summarize(page) {
  if (!validatePageModel(page).ok) return { error: '페이지 읽기 형식이 올바르지 않아요.' }
  const { title, blocks, content_hash } = page
  const response = await postAssist('/summaries/', { title, blocks, content_hash, source: 'current-tab' })
  if (response.status === 400) return { error: '요약할 본문을 찾지 못했어요. 읽을 문장을 선택한 뒤 다시 시도해 주세요.' }
  if ([401, 403].includes(response.status)) return { error: 'ScreenMate 웹에서 로그인해 주세요.' }
  if (!response.ok) return { error: '요약 서버에 연결할 수 없어요.' }
  return { data: await response.json() }
}

async function hasOffscreen() {
  const contexts = await chrome.runtime.getContexts({
    contextTypes: ['OFFSCREEN_DOCUMENT'],
    documentUrls: [chrome.runtime.getURL(offscreenPath)],
  })
  return contexts.length > 0
}

async function ensureOffscreen() {
  if (await hasOffscreen()) return
  creatingOffscreen ??= chrome.offscreen.createDocument({
    url: offscreenPath, reasons: ['AUDIO_PLAYBACK'], justification: '현재 페이지의 한국어 요약을 읽습니다.',
  }).finally(() => { creatingOffscreen = undefined })
  await creatingOffscreen
}

async function speak(payload) {
  const current = ++speechRevision
  chrome.tts.stop()
  if (await hasOffscreen()) {
    if (current !== speechRevision) return { cancelled: true }
    await sendMessage(MESSAGE_TYPES.SPEAK, { offscreen: true, stop: true })
  }
  if (current !== speechRevision) return { cancelled: true }
  if (payload?.stop) {
    return { ok: true }
  }
  const text = payload?.text
  if (typeof text !== 'string' || !text.trim() || text.length > 1000) return { ok: false }
  const saved = await chrome.storage.local.get('sm_settings').catch(() => ({}))
  const rate = Math.max(0.5, Math.min(2, Number(saved.sm_settings?.tts_rate) || 1))
  if (current !== speechRevision) return { cancelled: true }
  const localVoice = payload.preferLocal && (await chrome.tts.getVoices())
    .find(({ lang, remote }) => remote === false && /^ko(?:[-_]|$)/i.test(lang ?? ''))
  if (current !== speechRevision) return { cancelled: true }
  if (!payload.localOnly && !localVoice) try {
    const response = await postAssist('/speech/', { text }, 4500)
    if (!response.ok || !response.headers.get('Content-Type')?.startsWith('audio/mpeg')) {
      throw new Error('신경망 음성을 받을 수 없어요.')
    }
    const bytes = new Uint8Array(await response.arrayBuffer())
    let binary = ''
    for (const byte of bytes) binary += String.fromCharCode(byte)
    await ensureOffscreen()
    if (current !== speechRevision) return { cancelled: true }
    const result = await sendMessage(MESSAGE_TYPES.SPEAK, { offscreen: true, audio: btoa(binary), rate })
    if (result?.ok || result?.cancelled) return result
  } catch {
    // 온라인 음성 연결이 끊기면 Chrome 음성으로 이어서 읽는다.
  }
  if (current !== speechRevision) return { cancelled: true }
  const voice = localVoice || (await chrome.tts.getVoices()).find(({ lang, remote }) => (!payload.localOnly || remote === false) && /^ko(?:[-_]|$)/i.test(lang ?? ''))
  if (!voice || current !== speechRevision) return { ok: false }
  return new Promise(resolve => {
    chrome.tts.speak(text, {
      rate, voiceName: voice.voiceName, lang: 'ko-KR',
      onEvent({ type }) {
        if (['end', 'error', 'interrupted', 'cancelled'].includes(type)) resolve({ ok: type === 'end', fallback: true })
      },
    }, () => { if (chrome.runtime.lastError) resolve({ ok: false }) })
  })
}

async function voiceSearch(payload, sender) {
  if (payload?.cancelAnswer) return talk.cancel(sender)
  if (payload?.displayedAnswer) return talk.acknowledge(payload, sender)
  if (payload?.openMicrophone && Number.isInteger(sender.tab?.id)) {
    if (!payload.microphoneId) return { ok: false }
    const url = chrome.runtime.getURL(microphonePath) + '?' + new URLSearchParams({
      tab: sender.tab.id, microphoneId: payload.microphoneId,
    })
    await chrome.tabs.create({ url, openerTabId: sender.tab.id })
    return { ok: true }
  }
  if (payload?.recordAction) {
    const response = await postAssist('/users/me/voice-commands/', { action: payload.recordAction })
    return { ok: response.ok }
  }
  if (typeof payload?.interpret === 'string') {
    const response = await postAssist('/voice-commands/', { text: payload.interpret })
    const result = await response.json()
    return response.ok ? { data: result } : { error: result.detail || '명령을 알아듣지 못했어요.' }
  }
  if (typeof payload?.refine === 'string') {
    const text = payload.refine.trim().slice(0, 300)
    if (!text) return { error: '궁금한 내용을 입력해 주세요.' }
    const response = await postAssist('/search-query/', { text })
    const result = await response.json()
    return response.ok ? { data: { query: result.query } } : { error: result.detail ?? '검색할 내용을 다시 말해 주세요.' }
  }
  if (typeof payload?.question === 'string') {
    return talk.ask(payload, sender)
  }
  if (typeof payload?.query === 'string') {
    const query = payload.query.trim().slice(0, 200)
    if (!query) return { error: '검색어를 입력해 주세요.' }
    const response = await assistRequest('/search/?' + new URLSearchParams({ query }))
    const result = await response.json()
    return response.ok ? { data: result } : { error: result.detail ?? '다음 검색에 실패했어요.' }
  }
  const microphone = chrome.runtime.getURL(microphonePath)
  if (!sender.url?.startsWith(microphone + '?') || !Number.isInteger(payload?.sourceTab) ||
      sender.tab?.openerTabId !== payload.sourceTab) return { ok: false }
  const microphoneId = new URL(sender.url).searchParams.get('microphoneId')
  if (!microphoneId) return { ok: false }
  let transcript = payload.localText
  if (transcript === undefined) {
    if (typeof payload.wav !== 'string' || payload.wav.length > 700000) return { ok: false }
    const bytes = Uint8Array.from(atob(payload.wav), character => character.charCodeAt(0))
    const form = new FormData()
    form.append('audio', new Blob([bytes], { type: 'audio/wav' }), 'speech.wav')
    const response = await assistRequest('/transcriptions/', { method: 'POST', body: form })
    const result = await response.json()
    if (!response.ok) return { error: result.detail ?? '음성을 인식하지 못했어요.' }
    transcript = result.transcript
  }
  if (typeof transcript !== 'string' || !transcript.trim() || transcript.length > 300) return { ok: false }
  const delivery = await sendToTab(payload.sourceTab, MESSAGE_TYPES.SPEECH_TEXT, { transcript, microphoneId }).catch(() => null)
  if (!delivery?.ok) return { error: '원래 페이지에서 ScreenMate 메뉴를 다시 열어 주세요.' }
  await chrome.tabs.update(payload.sourceTab, { active: true }).catch(() => {})
  return { ok: true }
}

receiveMessage(({ type, payload }, sender, reply) => {
  if (payload?.offscreen) return
  const operation = type === MESSAGE_TYPES.PAGE_PARSED ? summarize(payload) :
    type === MESSAGE_TYPES.SPEAK ? speak(payload) : voiceSearch(payload, sender)
  operation.then(reply, () => reply({ error: 'ScreenMate 서버 연결을 확인해 주세요.' }))
  return true
}, [MESSAGE_TYPES.PAGE_PARSED, MESSAGE_TYPES.SPEAK, MESSAGE_TYPES.SPEECH_TEXT])

const phonePair = createPhonePairHandler(chrome.storage.session, assistRequest, async () => {
  const web = new URL(import.meta.env.VITE_SCREENMATE_WEB_ORIGIN || 'http://localhost:5173')
  if (web.protocol !== 'https:' && !(web.protocol === 'http:' && ['localhost', '127.0.0.1'].includes(web.hostname))) {
    throw new Error('Invalid ScreenMate origin')
  }
  await chrome.tabs.create({ url: new URL('/remote', web).href })
}, tab => talk.clear(tab))
receiveMessage(({ payload }, sender, reply) => {
  phonePair.handle(payload, sender).then(reply, () => reply({ error: '휴대폰 연결 상태를 저장하지 못했어요. 다시 시도해 주세요.' }))
  return true
}, [MESSAGE_TYPES.PHONE_PAIR])

chrome.commands.onCommand.addListener(async (command) => {
  if (command !== 'toggle-overlay') return

  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true })
  if (!tab?.id) return

  try {
    await sendToTab(tab.id, MESSAGE_TYPES.OVERLAY_TOGGLE)
  } catch {
    // 확장 프로그램이 접근할 수 없는 탭에는 content script가 없다.
  }
})

receiveMessage(({ payload }, sender, reply) => {
  const tab = sender.tab?.id
  if (!Number.isInteger(tab) || sender.frameId !== 0) return
  const key = 'sm_resume_' + tab
  async function resume() {
    if (payload?.remember) {
      await chrome.storage.session.set({ [key]: Date.now() + 15000 })
      return { ok: true }
    }
    if (payload?.restore) {
      const saved = await chrome.storage.session.get(key)
      await chrome.storage.session.remove(key)
      return { restore: saved[key] > Date.now() }
    }
  }
  resume().then(reply, () => reply({ restore: false }))
  return true
}, [MESSAGE_TYPES.SET_MODE])
chrome.tabs.onRemoved.addListener(id => chrome.storage.session.remove('sm_resume_' + id))
chrome.tabs.onRemoved.addListener(id => { void phonePair.removeTab(id).catch(() => {}) })
