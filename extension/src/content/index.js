import {
  createHost,
  openOverlay as mountOverlay,
  closeOverlay as unmountOverlay,
  updateOverlay,
  updateOverlaySettings,
  isOverlayOpen,
} from './mount.js'
import { showBadges } from './badges.js'
import { runCommand } from './executor.js'
import { collectPage } from './collect/index.js'
import { observePage } from './collect/observe.js'
import { shallowRef } from 'vue'
import { mountMenu } from '../menu/index.js'
import { MESSAGE_TYPES, createMessage, receiveMessage, sendMessage } from '../shared/messages.js'
import { validatePageModel } from '../shared/schema.js'
import { collectionSignature } from './view/easyView.js'
import { getLabel } from './collect/label.js'
import { createRecommendationClient, actionLogPayload, isRecommendedCommand, resolveRecommendedNumber } from './recommend.js'

let stopObserving = null
let collectionVersion = 0
let previousSignature = ''
let previousAddress = ''
let addressTimer = null
let interests = null
let interestsVersion = 0
const menuSettings = shallowRef(undefined)
let settings = null
let settingsVersion = 0
let overlayControls = null
let currentModel = null
let currentMeta = null
const recommendations = createRecommendationClient()
let attributeObserver = null
let attributeTimer = null
const storage = globalThis.chrome?.storage
storage?.onChanged?.addListener((changes, area) => {
  if (area !== 'local') return
  if (changes.sm_token) {
    recommendations.clear()
    if (isOverlayOpen()) void refreshOverlay()
  }
  if (changes.sm_settings) {
    settingsVersion += 1
    settings = changes.sm_settings.newValue ?? null
    menuSettings.value = settings
    updateOverlaySettings(settings)
  }
  if (changes.sm_interests) {
    interestsVersion += 1
    interests = changes.sm_interests.newValue ?? null
    if (isOverlayOpen()) void refreshOverlay()
  }
})
const initialInterestsVersion = interestsVersion
const initialSettingsVersion = settingsVersion
const preferencesReady = storage?.local?.get(['sm_interests', 'sm_settings']).then(result => {
  if (interestsVersion === initialInterestsVersion) interests = result.sm_interests ?? null
  if (settingsVersion === initialSettingsVersion) {
    settings = result.sm_settings ?? null
    menuSettings.value = settings
    updateOverlaySettings(settings)
  }
}).catch(() => {}) ?? Promise.resolve()

async function refreshOverlay() {
  const version = ++collectionVersion
  try {
    await preferencesReady
    const { model, meta } = await collectPage()
    if (!isOverlayOpen() || version !== collectionVersion) return
    if (!validatePageModel(model).ok) {
      throw new Error('페이지 수집 결과 형식이 올바르지 않습니다')
    }
    currentModel = model
    currentMeta = meta
    meta.pageUrl = location.href
    meta.interests = interests
    void recommendations.refresh(model, meta)
    const signature = collectionSignature(model, meta)
    if (signature === previousSignature && previousAddress === location.href) return
    previousSignature = signature
    previousAddress = location.href
    updateOverlay({ model, meta })
  } catch {
    if (!isOverlayOpen() || version !== collectionVersion) return
    updateOverlay(null)
    currentModel = null
    currentMeta = null
    recommendations.clear()
    previousSignature = ''
    // 오류 객체에는 원본 페이지 내용이 들어 있을 수 있어 기록하지 않는다.
    console.warn('[ScreenMate] 페이지를 읽지 못했습니다')
  }
}

let badges = null
let badgeVersion = 0
function clearBadges() {
  badgeVersion++
  badges?.close()
  badges = null
}
async function openBadges() {
  closeOverlay()
  const version = badgeVersion
  const { model, meta } = await collectPage()
  if (version !== badgeVersion) return
  currentModel = model
  currentMeta = meta
  badges = showBadges(createHost().menu.parentElement, model.actions)
}
function openOverlay() {
  clearBadges()
  if (isOverlayOpen()) return
  mountOverlay(undefined, closeOverlay, ctx.runCommand, settings)
  previousSignature = ''
  previousAddress = location.href
  addressTimer = setInterval(() => {
    if (previousAddress !== location.href) void refreshOverlay()
  }, 500)
  stopObserving = observePage(document, refreshOverlay)
  // 기존 감시기는 자식·텍스트 변경을 맡고, 탭·팝업의 속성 변경은 여기서 보완한다.
  attributeObserver = new MutationObserver(records => {
    if (!records.some(record => !record.target.closest('#screenmate-root'))) return
    clearTimeout(attributeTimer)
    attributeTimer = setTimeout(refreshOverlay, 500)
  })
  attributeObserver.observe(document.documentElement, { subtree: true, attributes: true,
    attributeFilter: ['hidden', 'class', 'style', 'aria-hidden', 'aria-selected', 'aria-expanded', 'disabled'] })
  void refreshOverlay()
}

function closeOverlay() {
  clearBadges()
  collectionVersion += 1
  stopObserving?.()
  stopObserving = null
  clearInterval(addressTimer)
  addressTimer = null
  attributeObserver?.disconnect()
  attributeObserver = null
  clearTimeout(attributeTimer)
  currentModel = null
  currentMeta = null
  recommendations.clear()
  unmountOverlay()
}

function toggleOverlay() {
  if (isOverlayOpen() || badges) closeOverlay()
  else if (settings?.default_mode === 'badge') void openBadges().catch(() => {
    console.warn('[ScreenMate] 화면 번호를 표시하지 못했습니다')
  })
  else openOverlay()
}

const ctx = {
  menuSettings,
  openBadges,
  hasBadges: () => Boolean(badges),
  runCommand: command => executeCommand(command),
  openOverlay,
  closeOverlay,
  resolveNumber: (no, action) => badges ? badges.resolve(no) : resolveRecommendedNumber(no) ?? overlayControls?.resolveNumber(no, action),
  backToHome: () => overlayControls?.backToHome(),
  zoom: direction => overlayControls?.zoom(direction),
  refresh: refreshOverlay,
  getInput: id => currentModel?.inputs.find(input => input.id === id),
  getScrollContainer: () => createHost().overlay,
  toggleOverlay,
  isOverlayOpen,
}
// mount.js의 기존 함수 인자를 유지하면서 현재 화면의 제어 함수를 연결한다.
ctx.runCommand.connect = controls => {
  overlayControls = controls
  return () => { if (overlayControls === controls) overlayControls = null }
}

async function executeCommand(command, confirmed = false, wasRecommended = isRecommendedCommand(command)) {
  const stableCommand = { ...command }
  if (['SEARCH', 'OPEN'].includes(command?.action) && !badges && (!currentModel || !isOverlayOpen())) {
    try {
      const page = await collectPage()
      currentModel = page.model
      currentMeta = page.meta
    } catch {
      return { ok: false, message: '화면을 읽지 못했어요. 다시 시도해 주세요', command }
    }
  }
  if (['OPEN', 'READ'].includes(command?.action) && /^\d+(?:번)?$/.test(command.target?.trim())) {
    const target = await ctx.resolveNumber(Number(command.target.trim().replace(/번$/, '')), command.action)
    if (badges && !target) return { ok: false, message: '현재 보이는 번호를 확인해 주세요.', command }
    if (typeof target === 'string') stableCommand.target = target
    else if (target?.action === 'SEARCH') {
      Object.assign(stableCommand, target)
      delete stableCommand.target
    }
    else if (target === true) {
      const result = { ok: true, message: '선택한 화면을 보여 드릴게요', command }
      overlayControls?.showResult(result)
      return result
    }
  }
  if (stableCommand.action === 'SEARCH' && !stableCommand.input) {
    const input = currentModel?.inputs.find(item =>
      item.kind === 'search' && !item.sensitive && item.id === currentMeta?.searchInputId)
    if (!input) return { ok: false, message: '이 페이지에서 검색창을 찾지 못했어요. 네이버 검색을 이용해 주세요.', command }
    stableCommand.input = input.id
  }
  // 클릭이 페이지를 이동시키거나 DOM을 바꾸기 전에 기록에 필요한 정보만 보관한다.
  const log = actionLogPayload(stableCommand, currentModel, currentMeta, document, location, wasRecommended)
  const result = await runCommand(stableCommand, { ...ctx, confirmed })
  if (result.ok && stableCommand.action === 'SEARCH') {
    if (!isOverlayOpen()) openOverlay()
    else void refreshOverlay()
  }
  recommendations.log(log, result)
  if (result.needsConfirm) {
    const id = stableCommand.target ?? stableCommand.input
    const element = [...document.querySelectorAll('[data-sm-id]')].find(el => el.dataset.smId === id)
    const address = location.href
    // 입력값은 읽지 않고 대상의 이름·이동 주소·폼 연결만 비교한다.
    const fingerprint = el => el && [getLabel(el), el.getAttribute('href'), el.getAttribute('type'),
      el.form?.getAttribute('action'), el.form?.getAttribute('method')].join('|')
    const identity = fingerprint(element)
    const form = element?.form
    const relatedButtons = () => form ? [...form.querySelectorAll('button, input[type="submit"]')]
      : [...document.querySelectorAll('[data-sm-id]')].filter(el => el.dataset.smId === ctx.getInput(id)?.submit_id)
    const buttons = relatedButtons()
    const buttonIdentities = buttons.map(fingerprint)
    openOverlay()
    overlayControls?.showResult(result, async () => {
      // 확인 사이에 화면·대상·폼이 바뀌면 이전 승인을 재사용하지 않는다.
      if (!element?.isConnected || element.dataset.smId !== id || location.href !== address || fingerprint(element) !== identity || element.form !== form
        || relatedButtons().length !== buttons.length || relatedButtons().some((button, index) => button !== buttons[index])
        || buttons.some((button, index) => !button.isConnected || fingerprint(button) !== buttonIdentities[index])) {
        await refreshOverlay()
        overlayControls?.showResult({ ok: false, message: '화면이 바뀌었어요. 다시 선택해 주세요' })
        return
      }
      await executeCommand(stableCommand, true, wasRecommended)
    })
  } else overlayControls?.showResult(result)
  return result
}
const { menu } = createHost()
mountMenu(menu, ctx)

// Only the current tab may restore its own easy view after a full navigation.
window.addEventListener('pagehide', () => {
  if (isOverlayOpen()) {
    void sendMessage(MESSAGE_TYPES.SET_MODE, { remember: true }).catch(() => {})
  }
})
void sendMessage(MESSAGE_TYPES.SET_MODE, { restore: true }).then(async result => {
  if (result?.restore) {
    await preferencesReady
    if (!badges && !isOverlayOpen()) openOverlay()
  }
}).catch(() => {})

receiveMessage((message, _sender, sendResponse) => {
  if (message.type === MESSAGE_TYPES.OVERLAY_TOGGLE) toggleOverlay()
  else if (message.type === MESSAGE_TYPES.RUN_COMMAND) {
    void ctx.runCommand(message.payload).then(result => {
      sendResponse(createMessage(MESSAGE_TYPES.COMMAND_RESULT, result))
    })
    return true
  }
}, [MESSAGE_TYPES.OVERLAY_TOGGLE, MESSAGE_TYPES.RUN_COMMAND])
