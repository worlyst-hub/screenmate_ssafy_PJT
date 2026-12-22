<script setup>
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from 'vue'
import { voiceCommand } from './voice-command.js'
import { glossary } from './glossary.js'
import { collectPage } from './readable-page.js'
import { MESSAGE_TYPES, receiveMessage, sendMessage } from '../shared/messages.js'
import { clampCircle, placeDrawer } from './position.js'

const { ctx } = defineProps({ ctx: { type: Object, required: true } })
const opened = ref(false)
const CIRCLE_SIZE = 72
const POSITION_KEY = 'sm_menu_position'
const viewport = ref({ width: window.innerWidth, height: window.innerHeight })
const circle = ref(clampCircle({
  x: viewport.value.width - 16 - CIRCLE_SIZE / 2,
  y: viewport.value.height / 2,
  size: CIRCLE_SIZE,
  viewport: viewport.value,
}))
const handle = ref(null)
const drawer = ref(null)
const drawerContent = ref(null)
const placement = ref(null)
const dragging = ref(false)
let pointer = null
let suppressClick = false
let interacted = false
let disposed = false
let resizeObserver = null
let layoutFrame = null
let positionWrite = Promise.resolve()

const handleStyle = computed(() => ({ left: `${circle.value.x}px`, top: `${circle.value.y}px` }))
const drawerStyle = computed(() => placement.value ? {
  left: `${placement.value.left}px`, top: `${placement.value.top}px`,
  maxHeight: `${placement.value.maxHeight}px`,
} : { visibility: 'hidden' })

function moveCircle(x, y) {
  circle.value = clampCircle({ x, y, size: CIRCLE_SIZE, viewport: viewport.value })
}

async function restorePosition() {
  try {
    const result = await globalThis.chrome?.storage?.local?.get(POSITION_KEY)
    const saved = result?.[POSITION_KEY]
    if (disposed || interacted || !saved || saved.side !== preferences.value?.menu_side || ![saved.x, saved.y].every(value => Number.isFinite(value) && value >= 0 && value <= 1)) return
    moveCircle(saved.x * viewport.value.width, saved.y * viewport.value.height)
  } catch { /* 저장소를 읽지 못하면 처음 위치를 유지한다. */ }
}

function savePosition() {
  const saved = {
    side: preferences.value?.menu_side,
    x: circle.value.x / Math.max(1, viewport.value.width),
    y: circle.value.y / Math.max(1, viewport.value.height),
  }
  // 방향키를 연속으로 눌러도 마지막 위치가 마지막에 기록되게 한다.
  positionWrite = positionWrite.then(() => globalThis.chrome?.storage?.local?.set({ [POSITION_KEY]: saved })).catch(() => {})
}

function startPointer(event) {
  if (!event.isPrimary || event.button !== 0 || pointer) return
  interacted = true
  suppressClick = false
  pointer = { id: event.pointerId, x: event.clientX, y: event.clientY, origin: { ...circle.value } }
  event.currentTarget.setPointerCapture(event.pointerId)
  event.currentTarget.focus({ preventScroll: true })
}

function movePointer(event) {
  if (pointer?.id !== event.pointerId) return
  const dx = event.clientX - pointer.x
  const dy = event.clientY - pointer.y
  if (Math.hypot(dx, dy) > 6) dragging.value = true
  if (dragging.value) moveCircle(pointer.origin.x + dx, pointer.origin.y + dy)
}

function endPointer(event) {
  if (pointer?.id !== event.pointerId) return
  movePointer(event)
  suppressClick = dragging.value
  if (dragging.value) savePosition()
  releasePointer(event)
}

function releasePointer(event) {
  pointer = null
  dragging.value = false
  if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId)
}

function cancelPointer(event) {
  if (pointer?.id !== event.pointerId) return
  suppressClick = true
  releasePointer(event)
}

function toggleMenu(event) {
  // 포인터 뒤에 생기는 click만 막고 Enter·Space·보조기기 클릭은 허용한다.
  if (suppressClick && event.detail !== 0) {
    suppressClick = false
    return
  }
  suppressClick = false
  opened.value = !opened.value
}

function moveWithKeyboard(event) {
  const steps = { ArrowLeft: [-32, 0], ArrowRight: [32, 0], ArrowUp: [0, -32], ArrowDown: [0, 32] }
  const step = steps[event.key]
  if (!step) return
  event.preventDefault()
  event.stopPropagation()
  if (pointer) return
  interacted = true
  moveCircle(circle.value.x + step[0], circle.value.y + step[1])
  savePosition()
}

function closeWithEscape(event) {
  if (phoneOpened.value) {
    if (event.key === 'Escape') {
      event.preventDefault()
      event.stopPropagation()
      closePhonePairing()
    } else if (event.key === 'Tab') {
      const buttons = [...phoneDialog.value.querySelectorAll('button:not(:disabled)')]
      const active = phoneDialog.value.getRootNode().activeElement
      const index = buttons.indexOf(active)
      const next = event.shiftKey ? (index <= 0 ? buttons.length - 1 : index - 1) : (index + 1) % buttons.length
      event.preventDefault()
      event.stopPropagation()
      buttons[next]?.focus()
    }
    return
  }
  if (event.key !== 'Escape' || !opened.value) return
  event.preventDefault()
  event.stopPropagation()
  opened.value = false
  handle.value?.focus({ preventScroll: true })
}

function updatePlacement() {
  if (!drawer.value || !drawerContent.value) return
  const style = getComputedStyle(drawer.value)
  // 스크롤로 제한된 창 높이 대신 내부 내용의 전체 높이를 잰다.
  const extraHeight = ['paddingTop', 'paddingBottom', 'borderTopWidth', 'borderBottomWidth']
    .reduce((sum, key) => sum + parseFloat(style[key]), 0)
  placement.value = placeDrawer({
    ...circle.value, size: CIRCLE_SIZE, viewport: viewport.value,
    drawer: { width: drawer.value.getBoundingClientRect().width, height: drawerContent.value.getBoundingClientRect().height + extraHeight },
  })
}

function schedulePlacement() {
  if (layoutFrame !== null) return
  layoutFrame = requestAnimationFrame(() => {
    layoutFrame = null
    updatePlacement()
  })
}

function resizeViewport() {
  viewport.value = { width: window.innerWidth, height: window.innerHeight }
  moveCircle(circle.value.x, circle.value.y)
}

watch([circle, viewport], updatePlacement, { flush: 'post' })
watch(drawer, element => {
  resizeObserver?.disconnect()
  placement.value = null
  if (!element) return
  updatePlacement()
  resizeObserver = new ResizeObserver(schedulePlacement)
  resizeObserver.observe(element)
  resizeObserver.observe(drawerContent.value)
}, { flush: 'post' })

onMounted(() => {
  ctx.summarize = () => {
    opened.value = true
    if (busy.value) stop()
    else void read()
  }
  window.addEventListener('resize', resizeViewport)
  window.addEventListener('keydown', closeWithEscape, true)
})

onUnmounted(() => {
  delete ctx.summarize
  disposed = true
  resizeObserver?.disconnect()
  if (layoutFrame !== null) cancelAnimationFrame(layoutFrame)
  window.removeEventListener('resize', resizeViewport)
  window.removeEventListener('keydown', closeWithEscape, true)
})

const terms = ref(null)

function explainPage() {
  const text = (ctx.getPageModel?.() ?? collectPage()).blocks.map(block => block.text).join('\n')
  terms.value = glossary(text)
}

async function readTerm(item) {
  try {
    const result = await sendMessage(MESSAGE_TYPES.SPEAK, { text: item.term + '. ' + item.alternative })
    if (!result?.ok && !result?.cancelled) throw Error()
  } catch {
    status.value = '풀이를 읽지 못했어요.'
  }
}
const answer = ref('')
const answerError = ref('')
let answerRevision = 0
const answering = ref(false)
const suggestion = ref(null)
const interpreting = ref(false)
const labels = { BACK: '뒤로 가기', SUMMARIZE: '요약 듣기', in: '글자 크게', out: '글자 작게', up: '위로', down: '아래로' }
async function interpret() {
  resetQuestion()
  const version = refineRevision
  interpreting.value = true
  try {
    const result = await sendMessage(MESSAGE_TYPES.SPEECH_TEXT, { interpret: query.value })
    if (version !== refineRevision) return
    const command = result?.data
    if (['BACK', 'ZOOM', 'SCROLL', 'SUMMARIZE'].includes(command?.action)) suggestion.value = command
    else searchStatus.value = result?.error || command?.reply || '명령을 다시 말해 주세요.'
  } catch {
    if (version === refineRevision) searchStatus.value = '명령 해석 서버에 연결하지 못했어요.'
  } finally {
    if (version === refineRevision) interpreting.value = false
  }
}
async function runLocal() {
  const command = voiceCommand(query.value) || suggestion.value
  if (!command) return
  if (!suggestion.value) {
    void sendMessage(MESSAGE_TYPES.SPEECH_TEXT, { recordAction: command.action }).catch(() => {})
  }
  suggestion.value = null
  if (command.action === 'SUMMARIZE') return read()
  if (command.action === 'ZOOM' && !ctx.isOverlayOpen()) ctx.openOverlay()
  if (command.action === 'OPEN' && !ctx.isOverlayOpen() && !ctx.hasBadges?.()) {
    searchStatus.value = '먼저 쉬운 화면을 열고 버튼 번호를 확인해 주세요.'
    return
  }
  const result = await ctx.runCommand(command)
  searchStatus.value = result?.message || '화면을 확인해 주세요.'
}

async function ask() {
  if (!query.value.trim()) return
  const current = ++answerRevision
  answerError.value = ''
  answering.value = true
  answer.value = ''
  try {
    const result = await sendMessage(MESSAGE_TYPES.SPEECH_TEXT, { question: query.value })
    if (current !== answerRevision) return
    if (result?.data?.answer) answer.value = result.data.answer
    else answerError.value = result?.error ?? 'AI 답변을 받지 못했어요.'
  } catch {
    if (current === answerRevision) answerError.value = 'AI 답변 서버에 연결할 수 없어요.'
  } finally {
    if (current === answerRevision) answering.value = false
  }
}


async function readAnswer() {
  try {
    const result = await sendMessage(MESSAGE_TYPES.SPEAK, { text: answer.value })
    if (!result?.ok && !result?.cancelled) throw Error()
  } catch {
    answerError.value = '답변 음성을 재생하지 못했어요.'
  }
}

const busy = ref(false)
const status = ref('')
const summary = ref(null)
const overlayOpen = ref(false)
const numbered = ref(false)
const questionOpened = ref(false)
const queryInput = ref(null)
const query = ref('')
const refinedQuery = ref('')
const refining = ref(false)
const searchResults = ref(null)
const searchStatus = ref('')
const searching = ref(false)
let revision = 0
let refineRevision = 0
let searchRevision = 0
let overlayTimer

function syncOverlay() {
  numbered.value = Boolean(ctx.hasBadges?.())
  overlayOpen.value = Boolean(ctx.isOverlayOpen())
}

function toggleOverlay() {
  if (ctx.openOverlay && !ctx.isOverlayOpen()) ctx.openOverlay()
  else ctx.toggleOverlay()
  // 쉬운 화면을 켜면 메뉴 창을 접어 화면을 가리지 않는다(T-29).
  if (ctx.isOverlayOpen()) opened.value = false
  syncOverlay()
}

watch(opened, value => {
  clearInterval(overlayTimer)
  if (!value) return
  syncOverlay()
  overlayTimer = setInterval(syncOverlay, 1000)
})

function resetQuestion() {
  interpreting.value = false
  suggestion.value = null
  ++answerRevision
  answering.value = false
  answer.value = answerError.value = ''
  ++refineRevision
  ++searchRevision
  refining.value = false
  searching.value = false
  refinedQuery.value = ''
  searchResults.value = null
  searchStatus.value = ''
}

function askAgain() {
  query.value = ''
  resetQuestion()
  queryInput.value?.focus()
}

async function refineQuestion() {
  resetQuestion()
  if (!query.value.trim()) {
    searchStatus.value = '궁금한 내용을 입력해 주세요.'
    return
  }
  const current = refineRevision
  refining.value = true
  try {
    const result = await sendMessage(MESSAGE_TYPES.SPEECH_TEXT, { refine: query.value.trim().slice(0, 300) })
    if (current !== refineRevision) return
    if (!result?.data?.query?.trim()) throw Error(result?.error ?? '검색할 내용을 다시 말해 주세요.')
    refinedQuery.value = result.data.query
  } catch (error) {
    if (current === refineRevision) searchStatus.value = error.message || '검색할 내용을 다시 말해 주세요.'
  } finally {
    if (current === refineRevision) refining.value = false
  }
}

async function search() {
  const current = ++searchRevision
  if (!refinedQuery.value.trim()) return
  searching.value = true
  searchResults.value = null
  searchStatus.value = '다음에서 검색하고 있어요.'
  try {
    const result = await sendMessage(MESSAGE_TYPES.SPEECH_TEXT, { query: refinedQuery.value })
    if (current !== searchRevision) return
    if (!result?.data) throw Error(result?.error ?? '검색 서버를 확인해 주세요.')
    searchResults.value = result.data
    searchStatus.value = result.data.items.length ? '' : '검색 결과가 없어요.'
  } catch (error) {
    if (current === searchRevision) searchStatus.value = error.message
  } finally {
    if (current === searchRevision) searching.value = false
  }
}

const PHONE_SCAN_HINT = '휴대폰 기본 카메라로 QR을 비춰 주세요'
const phoneOpened = ref(false)
const phoneDialog = ref(null)
const phoneCloseButton = ref(null)
const qrContainer = ref(null)
const phoneSession = ref(null)
const phoneStatus = ref('')
const phoneNeedsLogin = ref(false)
const phoneFailed = ref(false)
let phoneRevision = 0
let phoneTimer

function deletePhoneSession(id) {
  if (id) void sendMessage(MESSAGE_TYPES.PHONE_PAIR, { action: 'close', id }).catch(() => {})
}

function closePhonePairing(restoreFocus = true) {
  ++phoneRevision
  clearTimeout(phoneTimer)
  const id = phoneSession.value?.id
  phoneSession.value = null
  phoneOpened.value = false
  deletePhoneSession(id)
  if (restoreFocus) void nextTick(() => handle.value?.focus({ preventScroll: true }))
}

function appendQr(image) {
  const prefix = 'data:image/svg+xml;base64,'
  if (typeof image !== 'string' || !image.startsWith(prefix)) throw Error('QR 그림을 읽을 수 없어요.')
  const source = new DOMParser().parseFromString(atob(image.slice(prefix.length)), 'image/svg+xml')
  const svg = source.documentElement
  if (source.querySelector('parsererror') || svg.localName !== 'svg' || svg.namespaceURI !== 'http://www.w3.org/2000/svg') {
    throw Error('QR 그림을 읽을 수 없어요.')
  }
  // QR 도형만 허용해 실행 코드와 외부 리소스 참조를 함께 제거한다.
  const tags = new Set(['svg', 'g', 'path', 'rect', 'circle', 'ellipse', 'line', 'polygon', 'polyline'])
  const attributes = new Set(['xmlns', 'viewBox', 'width', 'height', 'x', 'y', 'd', 'fill', 'fill-rule',
    'stroke', 'stroke-width', 'cx', 'cy', 'r', 'rx', 'ry', 'x1', 'x2', 'y1', 'y2', 'points', 'transform'])
  for (const element of [svg, ...svg.querySelectorAll('*')]) {
    if (!tags.has(element.localName) || element.namespaceURI !== svg.namespaceURI) {
      element.remove()
      continue
    }
    for (const attribute of [...element.attributes]) {
      if (!attributes.has(attribute.name) || /url\s*\(/i.test(attribute.value)) element.removeAttribute(attribute.name)
    }
  }
  // 백엔드 SVG의 mm 크기를 반응형 CSS 크기로 바꿔도 QR 비율을 유지한다.
  svg.setAttribute('role', 'img')
  svg.setAttribute('aria-label', '휴대폰 카메라로 비출 연결 QR 코드')
  qrContainer.value.replaceChildren(document.importNode(svg, true))
}

async function pollPhone(id, after, current) {
  if (current !== phoneRevision || disposed) return
  try {
    const result = await sendMessage(MESSAGE_TYPES.PHONE_PAIR, { action: 'poll', id, after })
    if (current !== phoneRevision || disposed) return
    if (!result?.data) {
      phoneStatus.value = result?.error ?? '휴대폰 연결 상태를 확인할 수 없어요.'
      phoneNeedsLogin.value = result?.status === 401
      if (phoneNeedsLogin.value) phoneStatus.value = 'ScreenMate 웹에서 먼저 로그인해 주세요'
      if ([401, 404, 410].includes(result?.status)) {
        if (!phoneOpened.value) {
          phoneSession.value = null
          searchStatus.value = '휴대폰 연결이 끝났어요. 다시 연결해 주세요.'
        }
        return
      }
    } else {
      phoneStatus.value = result.data.status === 'connected'
        ? '휴대폰이 연결됐어요. 휴대폰에 말해 보세요'
        : PHONE_SCAN_HINT
      const last = result.data.items?.at(-1)
      if (last) {
        after = last.id
        if (typeof last.text === 'string' && last.text.trim()) {
          phoneOpened.value = false
          acceptTranscript(last.text, true)
        }
      }
    }
  } catch {
    if (current !== phoneRevision || disposed) return
    phoneStatus.value = '휴대폰 연결 상태를 확인할 수 없어요. 다시 확인하고 있어요.'
  }
  phoneTimer = setTimeout(() => pollPhone(id, after, current), 1000)
}

async function openPhonePairing() {
  closePhonePairing(false)
  const current = phoneRevision
  opened.value = false
  phoneOpened.value = true
  phoneFailed.value = false
  phoneNeedsLogin.value = false
  phoneStatus.value = 'QR을 만들고 있어요'
  await nextTick()
  if (current !== phoneRevision || disposed) return
  phoneCloseButton.value?.focus()
  try {
    const result = await sendMessage(MESSAGE_TYPES.PHONE_PAIR, { action: 'create' })
    // 생성 응답 전에 닫았거나 다시 열었다면 늦게 생긴 세션도 정리한다.
    if (current !== phoneRevision || disposed) {
      deletePhoneSession(result?.data?.id)
      return
    }
    if (!result?.data) {
      phoneNeedsLogin.value = result?.status === 401
      throw Error(phoneNeedsLogin.value ? 'ScreenMate 웹에서 먼저 로그인해 주세요' : result?.error ?? 'QR을 만들 수 없어요.')
    }
    phoneSession.value = result.data
    appendQr(result.data.qr_image)
    phoneStatus.value = PHONE_SCAN_HINT
    phoneTimer = setTimeout(() => pollPhone(result.data.id, 0, current), 1000)
  } catch (error) {
    if (current === phoneRevision) {
      phoneFailed.value = !phoneNeedsLogin.value
      phoneStatus.value = error.message
    }
  }
}

async function openPhoneWeb() {
  try {
    const result = await sendMessage(MESSAGE_TYPES.PHONE_PAIR, { action: 'open-web' })
    if (!result?.ok) throw new Error()
  } catch {
    phoneStatus.value = '로그인 화면을 열 수 없어요. ScreenMate 웹 주소를 확인해 주세요.'
  }
}

function openMicrophone() {
  query.value = ''
  resetQuestion()
  sendMessage(MESSAGE_TYPES.SPEECH_TEXT, { openMicrophone: true }).catch(() => {
    searchStatus.value = '마이크 화면을 열 수 없어요. 검색어를 직접 입력할 수 있어요.'
  })
}

function acceptTranscript(text, fromPhone = false) {
  if (phoneOpened.value) closePhonePairing(false)
  query.value = text.trim().slice(0, 300)
  opened.value = true
  questionOpened.value = true
  void nextTick(() => queryInput.value?.focus())
  const command = voiceCommand(query.value)
  if (!command) return void refineQuestion()
  resetQuestion()
  // 휴대폰에서 받은 글이나 번호만 말한 경우에는 PC에서 실행을 확인한다.
  if (!fromPhone && command.action === 'OPEN' && /눌러|열어|클릭|선택/.test(query.value)) {
    void runLocal().catch(() => { searchStatus.value = '현재 화면에서 번호를 다시 확인해 주세요.' })
  } else {
    searchStatus.value = '화면 명령 실행을 누르면 실행돼요.'
  }
}

const removeListener = receiveMessage(({ payload }, _sender, reply) => {
  if (typeof payload?.transcript !== 'string') return
  acceptTranscript(payload.transcript)
  reply({ ok: true })
}, [MESSAGE_TYPES.SPEECH_TEXT])
onUnmounted(() => {
  removeListener()
  clearInterval(overlayTimer)
  closePhonePairing(false)
  resetQuestion()
  ++revision
})

function stop() {
  ++revision
  busy.value = false
  sendMessage(MESSAGE_TYPES.SPEAK, { stop: true }).catch(() => {})
  // 멈추면 요약 상자를 닫아 메뉴를 처음 모습으로 돌린다.
  summary.value = null
  status.value = ''
}

async function read() {
  const current = ++revision
  busy.value = true
  summary.value = null
  status.value = '현재 페이지를 쉽게 정리하고 있어요.'
  try {
    const page = await (ctx.getPageModel?.() ?? collectPage())
    if (current !== revision) return
    if (!page?.blocks?.length) throw Error('이 페이지에서 읽을 글을 찾지 못했어요.')
    const result = await sendMessage(MESSAGE_TYPES.PAGE_PARSED, page)
    if (current !== revision) return
    if (!result?.data) throw Error(result?.error ?? '요약 서버에 연결할 수 없어요.')
    summary.value = result.data
    status.value = '자연스러운 한국어 음성으로 읽어주고 있어요.'
    const playback = await sendMessage(MESSAGE_TYPES.SPEAK, { text: result.data.sentences.join(' ') })
    if (current !== revision) return
    if (!playback?.ok) throw Error('음성을 재생하지 못했어요. 화면의 요약을 확인할 수 있어요.')
    status.value = playback.fallback ? '기본 한국어 음성으로 읽었어요.' : '읽어주기가 끝났어요.'
  } catch (error) {
    if (current === revision) status.value = error.message
  } finally {
    if (current === revision) busy.value = false
  }
}
const preferences = computed(() => ctx.menuSettings?.value)
// 메뉴 버튼은 시안(T-23) 순서로 고정한다. 웹 설정의 버튼 순서·선택은 메뉴에 반영하지 않는다.
const actions = computed(() => ['easy', 'summary', 'phone', 'voice'])
watch(() => preferences.value?.menu_side, side => {
  if (!interacted || side) moveCircle(side === 'left' ? 52 : viewport.value.width - 52, circle.value.y)
  if (side) void restorePosition()
}, { immediate: true })
watch(() => preferences.value?.menu_open, value => {
  opened.value = value === true
}, { immediate: true })
watch(actions, ids => {
  if (!ids.includes('phone') && (phoneOpened.value || phoneSession.value)) closePhonePairing()
  if (!ids.includes('voice')) questionOpened.value = false
  if (busy.value && (!preferences.value || (!ids.includes('summary') && !preferences.value.auto_read))) stop()
})
async function toggleNumbers() {
  try {
    if (ctx.hasBadges()) ctx.closeOverlay()
    else await ctx.openBadges()
    syncOverlay()
  } catch {
    status.value = '화면 번호를 표시하지 못했어요.'
  }
}
async function enlarge() {
  if (!ctx.isOverlayOpen()) ctx.openOverlay()
  await nextTick()
  ctx.zoom('in')
  syncOverlay()
}

// Only read a foreground page once. Never send automatic readings to a network TTS service.
let initialized = false
async function readIntro() {
  if (disposed || document.visibilityState !== 'visible' || !preferences.value?.auto_read) return
  const text = collectPage().blocks.map(block => block.text).join(' ').slice(0, 950)
  if (!text || busy.value) return
  const current = ++revision
  busy.value = true
  status.value = '페이지 앞부분을 읽고 있어요.'
  const result = await sendMessage(MESSAGE_TYPES.SPEAK, { text, localOnly: true }).catch(() => null)
  if (current !== revision) return
  busy.value = false
  status.value = result?.ok || result?.cancelled ? '' : '기기에 한국어 음성이 있는지 확인해 주세요.'
}
watch(preferences, settings => {
  if (initialized || settings === undefined) return
  initialized = true
  if (!settings?.menu_side) void restorePosition()
  if (!settings?.auto_read || document.visibilityState !== 'visible') return
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', readIntro, { once: true })
  else void readIntro()
}, { immediate: true })
onUnmounted(() => document.removeEventListener('DOMContentLoaded', readIntro))
</script>

<template>
  <button ref="handle" type="button" class="sm-handle" :class="{ 'is-dragging': dragging }"
    :style="handleStyle" :inert="phoneOpened" :aria-expanded="opened" aria-controls="sm-drawer"
    :aria-label="opened ? 'ScreenMate 메뉴 닫기' : 'ScreenMate 메뉴 열기'"
    @pointerdown.stop="startPointer" @pointermove.stop="movePointer" @pointerup.stop="endPointer"
    @pointercancel="cancelPointer" @lostpointercapture="cancelPointer"
    @keydown="moveWithKeyboard" @click.stop="toggleMenu">
    <span v-if="busy && !opened">읽는 중</span>
    <span v-else-if="opened">닫기</span>
    <span v-else>Screen<br>Mate</span>
  </button>
  <section v-if="opened" id="sm-drawer" ref="drawer" class="sm-drawer" :class="{ 'sm-contrast': preferences?.high_contrast }" :style="drawerStyle" aria-label="ScreenMate 메뉴">
    <div ref="drawerContent" class="sm-drawer-content">
      <h2>ScreenMate</h2>
      <div class="sm-controls">
        <button type="button" class="sm-action" :aria-pressed="overlayOpen"
          :aria-label="overlayOpen ? '1 쉬운 화면 끄고 원래 화면으로' : '1 쉬운 화면 켜기'" @click="toggleOverlay">
          <span class="sm-number" aria-hidden="true">1</span>
          <svg class="sm-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M3 4h18v13H3zM8 21h8M12 17v4" /></svg>
          <span>{{ overlayOpen ? '원래 화면' : '쉬운 화면' }}</span>
          <span v-if="overlayOpen" class="sm-state">켜짐</span>
        </button>
        <button type="button" class="sm-action" :aria-pressed="busy"
          :aria-label="busy ? '2 요약 멈추기' : '2 요약 듣기'" @click="busy ? stop() : read()">
          <span class="sm-number" aria-hidden="true">2</span>
          <svg class="sm-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="m11 4-6 5H2v6h3l6 5zM15 8q4 4 0 8M18 4q8 8 0 16" /></svg>
          <span>{{ busy ? '요약 멈추기' : '요약 듣기' }}</span>
          <span v-if="busy" class="sm-state">읽는 중</span>
        </button>
        <div class="sm-summary-group">
          <div v-if="status || summary" class="sm-summary" role="status">
            <p v-if="status">{{ status }}</p>
            <section v-if="summary" aria-label="쉬운 요약">
              <h3>{{ summary.title }}</h3>
              <ol><li v-for="(line, index) in summary.sentences" :key="index">{{ line }}</li></ol>
            </section>
          </div>
        </div>
        <button type="button" class="sm-action" :aria-pressed="!!phoneSession" :aria-label="phoneSession ? '3 휴대폰 연결 끊기' : '3 휴대폰 연결 QR 열기'" @click="phoneSession ? closePhonePairing(false) : openPhonePairing()">
          <span class="sm-number" aria-hidden="true">3</span>
          <svg class="sm-icon" viewBox="0 0 24 24" aria-hidden="true"><rect x="6" y="2" width="12" height="20" rx="2" /><path d="M10 18h4" /></svg>
          <span>{{ phoneSession ? '휴대폰 연결 끊기' : '휴대폰 연결' }}</span>
        </button>
        <button type="button" class="sm-action" :aria-pressed="questionOpened" :aria-expanded="questionOpened"
          aria-controls="sm-question" :aria-label="questionOpened ? '4 질문하기 접기' : '4 질문하기 펼치기'" @click="questionOpened = !questionOpened">
          <span class="sm-number" aria-hidden="true">4</span>
          <svg class="sm-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M3 3h18v14H9l-6 4zM8 8h8M8 12h5" /></svg>
          <span>질문하기</span><span v-if="questionOpened" class="sm-state">접기</span>
        </button>
        <section v-if="questionOpened" id="sm-question" aria-label="질문을 검색어로 다듬기">
          <button type="button" aria-label="이 글의 쉬운 말 풀이" @click="explainPage">📖 이 글의 쉬운 말 풀이</button>
          <section v-if="terms" aria-label="쉬운 말 풀이">
            <p role="status">{{ terms.length ? terms.length + '개 표현을 찾았어요.' : '읽은 글에서 사전에 등록된 표현을 찾지 못했어요.' }}</p>
            <ol>
              <li v-for="item in terms" :key="item.term">
                <strong>{{ item.term }}</strong> → {{ item.alternative }}
                <button type="button" :aria-label="item.term + ' 풀이 듣기'" @click="readTerm(item)">듣기</button>
              </li>
            </ol>
            <button type="button" @click="terms = null">풀이 닫기</button>
          </section>
          <form class="sm-search" @submit.prevent="voiceCommand(query) ? runLocal() : refineQuestion()">
            <p>PC에서 “6번 눌러 줘”라고 말하면 표시된 번호를 실행해요. 휴대폰 명령은 PC에서 확인해 주세요. 로그인하면 명령 종류와 시간이 기록돼요.</p>
            <label for="sm-query">궁금한 것을 편하게 적거나 말해 보세요</label>
            <input id="sm-query" ref="queryInput" v-model="query" maxlength="300" @input="resetQuestion">
            <div class="sm-button-row">
              <button v-if="!voiceCommand(query)" type="submit" class="sm-primary" :disabled="refining" :aria-label="refining ? '4-1 질문 다듬는 중' : '4-1 질문 다듬기'">
                <span aria-hidden="true">4-1</span>
                <svg class="sm-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="m4 16 12-12 4 4L8 20H4zM13 7l4 4" /></svg>
                {{ refining ? '다듬는 중' : '질문 다듬기' }}
              </button>
              <button type="button" aria-label="4-2 말로 묻기" @click="openMicrophone">
                <span aria-hidden="true">4-2</span>
                <svg class="sm-icon" viewBox="0 0 24 24" aria-hidden="true"><rect x="9" y="2" width="6" height="13" rx="3" /><path d="M5 11v2a7 7 0 0 0 14 0v-2M12 20v3" /></svg>
                말로 묻기
              </button>
            </div>
            <div class="sm-button-row">
              <button type="button" v-if="voiceCommand(query)" @click="runLocal">화면 명령 실행</button>
              <button v-else-if="suggestion" type="button" @click="runLocal">{{ labels[suggestion.direction || suggestion.action] }} 실행</button>
              <button v-else type="button" :disabled="!query.trim() || interpreting" @click="interpret">{{ interpreting ? '해석 중…' : 'AI로 화면 명령 해석' }}</button>
              <button v-if="!voiceCommand(query)" type="button" class="sm-primary" aria-label="AI에게 질문하기" :disabled="!query.trim() || answering" @click="ask">{{ answering ? '답변 생성 중…' : 'AI에게 질문하기' }}</button>
            </div>
          </form>
          <p v-if="answer" role="status">{{ answer }}</p>
          <p v-if="answerError" role="alert">{{ answerError }}</p>
          <div class="sm-button-row" v-if="answer">
            <button type="button" @click="readAnswer">답변 듣기</button>
            <button type="button" @click="stop">읽기 멈추기</button>
          </div>
          <div v-if="refinedQuery" class="sm-refined" aria-label="다듬은 검색어" aria-live="polite">
            <p class="sm-refined-label">이렇게 찾아볼까요?</p>
            <p class="sm-refined-query">{{ refinedQuery }}</p>
            <div class="sm-button-row">
              <button type="button" class="sm-primary" :disabled="searching" aria-label="4-3 이걸로 검색" @click="search">
                <span aria-hidden="true">4-3</span>
                <svg class="sm-icon" viewBox="0 0 24 24" aria-hidden="true"><circle cx="10" cy="10" r="7" /><path d="m15 15 6 6" /></svg>
                이걸로 검색
              </button>
              <button type="button" class="sm-secondary" aria-label="4-4 다시 묻기" @click="askAgain">
                <span aria-hidden="true">4-4</span>
                <svg class="sm-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 10a8 8 0 1 1 1 8M4 3v7h7" /></svg>
                다시 묻기
              </button>
            </div>
          </div>
          <p v-if="searchStatus" role="status">{{ searchStatus }}</p>
          <section v-if="searchResults?.items.length" aria-label="다음 검색 결과">
            <h3>{{ searchResults.provider === 'link' ? '다음 검색 바로가기' : '다음 검색 결과' }}</h3>
            <ol>
              <li v-for="item in searchResults.items" :key="item.url">
                <a :href="item.url" target="_blank" rel="noopener noreferrer">{{ item.title }}</a>
                <p>{{ item.description }}</p>
              </li>
            </ol>
          </section>
        </section>
      </div>
    </div>
  </section>
  <div v-if="phoneOpened" ref="phoneDialog" class="sm-phone-backdrop" role="dialog" aria-modal="true" aria-label="휴대폰 연결 QR 코드">
    <div class="sm-phone-card">
      <div v-show="phoneSession && !phoneFailed && !phoneNeedsLogin" ref="qrContainer" class="sm-qr"></div>
      <div class="sm-phone-content">
        <h2>{{ phoneSession && !phoneFailed ? '휴대폰으로 QR을 찍어 주세요' : '휴대폰 연결' }}</h2>
        <template v-if="phoneFailed">
          <button type="button" aria-label="QR 다시 만들기" @click="openPhonePairing">QR 다시 만들기</button>
          <button type="button" @click="openPhoneWeb">웹에서 QR 열기</button>
        </template>
        <!-- 제목과 같은 기본 안내는 다시 쓰지 않고, 연결됨·오류 같은 바뀐 상태만 보여 준다. -->
        <p role="status">{{ phoneStatus === PHONE_SCAN_HINT ? '' : phoneStatus }}</p>
        <button v-if="phoneNeedsLogin" type="button" aria-label="3-1 로그인하러 가기" @click="openPhoneWeb">
          <span aria-hidden="true">3-1</span>
          <svg class="sm-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M14 3h7v18h-7M2 12h14m-5-5 5 5-5 5" /></svg>
          로그인하러 가기
        </button>
        <button ref="phoneCloseButton" type="button" aria-label="3-2 휴대폰 연결 닫기" @click="closePhonePairing()">
          <span aria-hidden="true">3-2</span>
          <svg class="sm-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18" /></svg>
          연결 끊고 닫기
        </button>
      </div>
    </div>
  </div>
</template>
