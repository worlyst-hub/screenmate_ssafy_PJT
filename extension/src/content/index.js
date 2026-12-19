import {
  createHost,
  openOverlay as mountOverlay,
  closeOverlay as unmountOverlay,
  updateOverlay,
  isOverlayOpen,
} from './mount.js'
import { runCommand } from './executor.js'
import { collectPage } from './collect/index.js'
import { observePage } from './collect/observe.js'
import { mountMenu } from '../menu/index.js'
import { MESSAGE_TYPES, createMessage, receiveMessage } from '../shared/messages.js'
import { validatePageModel } from '../shared/schema.js'
import { collectionSignature } from './view/easyView.js'

let stopObserving = null
let collectionVersion = 0
let previousSignature = ''
let previousAddress = ''
let addressTimer = null
let interests = null
let interestsVersion = 0
const storage = globalThis.chrome?.storage
storage?.onChanged?.addListener((changes, area) => {
  if (area !== 'local' || !changes.sm_interests) return
  interestsVersion += 1
  interests = changes.sm_interests.newValue ?? null
  if (isOverlayOpen()) void refreshOverlay()
})
const initialInterestsVersion = interestsVersion
const interestsReady = storage?.local?.get('sm_interests').then(result => {
  if (interestsVersion === initialInterestsVersion) interests = result.sm_interests ?? null
}).catch(() => {}) ?? Promise.resolve()

async function refreshOverlay() {
  const version = ++collectionVersion
  const startedAt = performance.now()
  try {
    await interestsReady
    const { model, meta } = await collectPage()
    if (!isOverlayOpen() || version !== collectionVersion) return
    if (!validatePageModel(model).ok) {
      throw new Error('페이지 수집 결과 형식이 올바르지 않습니다')
    }
    meta.pageUrl = location.href
    meta.interests = interests
    const signature = collectionSignature(model, meta)
    if (signature === previousSignature && previousAddress === location.href) return
    previousSignature = signature
    previousAddress = location.href
    updateOverlay({ model, meta })
    const ms = (performance.now() - startedAt).toFixed(1)
    console.info('[ScreenMate] PageModel', model, `${ms}ms`)
  } catch {
    if (!isOverlayOpen() || version !== collectionVersion) return
    updateOverlay(null)
    previousSignature = ''
    // 오류 객체에는 원본 페이지 내용이 들어 있을 수 있어 기록하지 않는다.
    console.warn('[ScreenMate] 페이지를 읽지 못했습니다')
  }
}

function openOverlay() {
  if (isOverlayOpen()) return
  mountOverlay(undefined, closeOverlay, ctx.runCommand)
  previousSignature = ''
  previousAddress = location.href
  addressTimer = setInterval(() => {
    if (previousAddress !== location.href) void refreshOverlay()
  }, 500)
  stopObserving = observePage(document, refreshOverlay)
  void refreshOverlay()
}

function closeOverlay() {
  collectionVersion += 1
  stopObserving?.()
  stopObserving = null
  clearInterval(addressTimer)
  addressTimer = null
  unmountOverlay()
}

function toggleOverlay() {
  if (isOverlayOpen()) closeOverlay()
  else openOverlay()
}

const ctx = {
  runCommand: command => runCommand(command, { openOverlay, closeOverlay }),
  toggleOverlay,
  isOverlayOpen,
}
const { menu } = createHost()
mountMenu(menu, ctx)

receiveMessage((message, _sender, sendResponse) => {
  if (message.type === MESSAGE_TYPES.OVERLAY_TOGGLE) toggleOverlay()
  else if (message.type === MESSAGE_TYPES.RUN_COMMAND) {
    const result = runCommand(message.payload, { openOverlay, closeOverlay })
    sendResponse(createMessage(MESSAGE_TYPES.COMMAND_RESULT, result))
  }
}, [MESSAGE_TYPES.OVERLAY_TOGGLE, MESSAGE_TYPES.RUN_COMMAND])
