import {
  createHost,
  openOverlay as mountOverlay,
  closeOverlay as unmountOverlay,
  updateOverlay,
  updateOverlaySettings,
  isOverlayOpen,
} from './mount.js'
import { runCommand } from './executor.js'
import { collectPage } from './collect/index.js'
import { preloadTabs, withActionMemory, cacheSelectedTabs } from './preload.js'
import { mountMenu } from '../menu/index.js'
import { MESSAGE_TYPES, createMessage, receiveMessage } from '../shared/messages.js'
import { validatePageModel } from '../shared/schema.js'
import { getLabel } from './collect/label.js'
import { createRecommendationClient, actionLogPayload, isRecommendedCommand, resolveRecommendedNumber } from './recommend.js'

let collectionVersion = 0
let preloadController = null
let preloadTask = Promise.resolve()
let commandTimer = null
let previousAddress = ''
let addressTimer = null
let interests = null
let interestsVersion = 0
let settings = null
let settingsVersion = 0
let overlayControls = null
let currentModel = null
let currentMeta = null
const recommendations = createRecommendationClient()
const storage = globalThis.chrome?.storage
storage?.onChanged?.addListener((changes, area) => {
  if (area !== 'local') return
  if (changes.sm_token) {
    recommendations.clear()
  }
  if (changes.sm_settings) {
    settingsVersion += 1
    settings = changes.sm_settings.newValue ?? null
    updateOverlaySettings(settings)
  }
  if (changes.sm_interests) {
    interestsVersion += 1
    interests = changes.sm_interests.newValue ?? null
  }
})
const initialInterestsVersion = interestsVersion
const initialSettingsVersion = settingsVersion
const preferencesReady = storage?.local?.get(['sm_interests', 'sm_settings']).then(result => {
  if (interestsVersion === initialInterestsVersion) interests = result.sm_interests ?? null
  if (settingsVersion === initialSettingsVersion) {
    settings = result.sm_settings ?? null
    updateOverlaySettings(settings)
  }
}).catch(() => {}) ?? Promise.resolve()

async function refreshOverlay({ preload = true, selectedTab = null } = {}) {
  if (!isOverlayOpen()) return
  const version = ++collectionVersion
  preloadController?.abort()
  const previousTask = preloadTask
  const controller = new AbortController()
  preloadController = controller
  const address = location.href
  if (previousAddress !== address) { currentModel = null; currentMeta = null; recommendations.clear() }
  previousAddress = address
  clearTimeout(commandTimer)
  if (preload) updateOverlay(undefined)
  const active = () => isOverlayOpen() && version === collectionVersion && location.href === address
  let finish
  preloadTask = new Promise(resolve => { finish = resolve })
  try {
    await previousTask
    await preferencesReady
    if (!active()) return
    let page = await collectPage()
    if (!active()) return
    page = preload ? await preloadTabs(page, { signal: controller.signal }) : cacheSelectedTabs(page, currentMeta ?? {})
    if (!active()) return
    const { model, meta } = page
    if (!validatePageModel(model).ok) {
      throw new Error('페이지 수집 결과 형식이 올바르지 않습니다')
    }
    currentModel = model
    currentMeta = meta
    meta.pageUrl = location.href
    meta.interests = interests
    meta.revision = version
    meta.preferredTab = selectedTab
    void recommendations.refresh(model, meta)
    updateOverlay({ model, meta })
  } catch {
    if (!active()) return
    updateOverlay(null)
    currentModel = null
    currentMeta = null
    recommendations.clear()
    // 오류 객체에는 원본 페이지 내용이 들어 있을 수 있어 기록하지 않는다.
    console.warn('[ScreenMate] 페이지를 읽지 못했습니다')
  } finally {
    finish()
  }
}

function openOverlay() {
  if (isOverlayOpen()) return
  mountOverlay(undefined, closeOverlay, ctx.runCommand, settings)
  previousAddress = location.href
  addressTimer = setInterval(() => {
    if (previousAddress !== location.href) void refreshOverlay()
  }, 500)
  // 원래 페이지의 자동 탭 전환·광고 갱신은 열린 쉬운 화면을 바꾸지 않는다.
  void refreshOverlay()
}

function closeOverlay() {
  collectionVersion += 1
  preloadController?.abort()
  clearInterval(addressTimer)
  addressTimer = null
  clearTimeout(commandTimer)
  currentModel = null
  currentMeta = null
  recommendations.clear()
  unmountOverlay()
}

function toggleOverlay() {
  if (isOverlayOpen()) closeOverlay()
  else openOverlay()
}

const ctx = {
  runCommand: command => executeCommand(command),
  openOverlay,
  closeOverlay,
  resolveNumber: (no, action) => resolveRecommendedNumber(no) ?? overlayControls?.resolveNumber(no, action),
  backToHome: () => overlayControls?.backToHome(),
  zoom: direction => overlayControls?.zoom(direction),
  refresh: refreshOverlay,
  getActionMemory: id => currentMeta?.actionMemory?.[id],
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
ctx.runCommand.refresh = () => refreshOverlay()

async function executeCommand(command, confirmed = false, wasRecommended = isRecommendedCommand(command), confirmGuard = null) {
  const stableCommand = { ...command }
  if (['SEARCH', 'OPEN'].includes(command?.action) && (!currentModel || !isOverlayOpen())) {
    try {
      const page = withActionMemory(await collectPage())
      currentModel = page.model
      currentMeta = page.meta
    } catch {
      return { ok: false, message: '화면을 읽지 못했어요. 다시 시도해 주세요', command }
    }
  }
  if (['OPEN', 'READ'].includes(command?.action) && /^\d+(?:번)?$/.test(command.target?.trim())) {
    const target = await ctx.resolveNumber(Number(command.target.trim().replace(/번$/, '')), command.action)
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
  const selectedTab = currentMeta?.widgets?.some(widget => widget.tabIds?.includes(stableCommand.target))
    ? stableCommand.target : null
  // 클릭이 페이지를 이동시키거나 DOM을 바꾸기 전에 기록에 필요한 정보만 보관한다.
  const log = actionLogPayload(stableCommand, currentModel, currentMeta, document, location, wasRecommended)
  const result = await runCommand(stableCommand, { ...ctx, confirmed, confirmGuard })
  recommendations.log(log, result)
  if (result.needsConfirm) {
    if (result.confirmGuard) {
      const guard = result.confirmGuard
      openOverlay()
      overlayControls?.showResult(result, async () => {
        if (!guard()) {
          await refreshOverlay()
          overlayControls?.showResult({ ok: false, message: '화면이 바뀌었어요. 다시 선택해 주세요' })
          return
        }
        await executeCommand(stableCommand, true, wasRecommended, guard)
      })
      return result
    }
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
  if (result.ok && isOverlayOpen() && ['OPEN', 'SEARCH', 'BACK'].includes(stableCommand.action)) {
    clearTimeout(commandTimer)
    const address = location.href
    commandTimer = setTimeout(() => {
      if (location.href === address && previousAddress === address) void refreshOverlay({ preload: false, selectedTab })
      else void refreshOverlay()
    }, 500)
  }
  return result
}
const { menu } = createHost()
mountMenu(menu, ctx)

receiveMessage((message, _sender, sendResponse) => {
  if (message.type === MESSAGE_TYPES.OVERLAY_TOGGLE) toggleOverlay()
  else if (message.type === MESSAGE_TYPES.RUN_COMMAND) {
    void ctx.runCommand(message.payload).then(result => {
      sendResponse(createMessage(MESSAGE_TYPES.COMMAND_RESULT, result))
    })
    return true
  }
}, [MESSAGE_TYPES.OVERLAY_TOGGLE, MESSAGE_TYPES.RUN_COMMAND])
