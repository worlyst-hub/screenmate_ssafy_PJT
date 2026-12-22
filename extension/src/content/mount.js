import { createApp, h, nextTick, shallowRef } from 'vue'
import OverlayApp from './overlay/OverlayApp.vue'
import { styles } from './overlay/styles.js'

let app = null
const currentPage = shallowRef(undefined)
const currentSettings = shallowRef(null)
let previousFocus = null
let stopFocusTrap = null

// 쉬운 화면에서 처음 받을 곳: 검색창이 있으면 검색창, 없으면 쉬운 화면 자체
function focusInside(host) {
  const shadow = host.shadowRoot
  const target = shadow.querySelector('.sm-overlay .sm-page-search input') ?? shadow.querySelector('.sm-overlay')
  target?.focus({ preventScroll: true })
}

// 열려 있는 동안 원래 페이지(예: 다음 검색창 자동 포커스)가 포커스를 가져가면 쉬운 화면으로 되돌리고,
// 쉬운 화면 안에서 누른 키가 원래 페이지의 단축키로 전달되지 않게 막는다.
function trapFocus(host) {
  const onFocus = event => {
    if (!app || host.contains(event.target) || event.target === host) return
    focusInside(host)
  }
  const stopKeys = event => event.stopPropagation()
  document.addEventListener('focusin', onFocus, true)
  for (const type of ['keydown', 'keypress', 'keyup']) host.addEventListener(type, stopKeys)
  return () => {
    document.removeEventListener('focusin', onFocus, true)
    for (const type of ['keydown', 'keypress', 'keyup']) host.removeEventListener(type, stopKeys)
  }
}

// 화면이 새로 그려진 뒤 포커스가 쉬운 화면 밖이거나 쉬운 화면 틀에만 있으면 검색창으로 옮긴다.
function settleFocus() {
  const host = document.getElementById('screenmate-root')
  if (!app || !host) return
  const active = host.shadowRoot.activeElement
  if (document.activeElement !== host || !active || active.classList.contains('sm-overlay')) focusInside(host)
}

export function createHost() {
  let host = document.getElementById('screenmate-root')
  if (!host) {
    host = document.createElement('div')
    host.id = 'screenmate-root'
    const shadow = host.attachShadow({ mode: 'open' })
    const style = document.createElement('style')
    style.textContent = styles
    const layout = document.createElement('div')
    layout.className = 'sm-layout'
    const overlay = document.createElement('main')
    overlay.className = 'sm-overlay'
    overlay.hidden = true
    overlay.tabIndex = -1
    overlay.setAttribute('role', 'dialog')
    overlay.setAttribute('aria-label', 'ScreenMate 쉬운 화면')
    const menu = document.createElement('aside')
    menu.className = 'sm-menu'
    menu.setAttribute('aria-label', 'ScreenMate 메뉴 영역')
    layout.append(overlay, menu)
    shadow.append(style, layout)
    document.documentElement.append(host)
  }
  return { overlay: host.shadowRoot.querySelector('.sm-overlay'), menu: host.shadowRoot.querySelector('.sm-menu') }
}

export function isOverlayOpen() {
  return app !== null
}

export function openOverlay(page, onClose = closeOverlay, runCommand, settings = null) {
  if (app) return
  const { overlay } = createHost()
  overlay.hidden = false
  previousFocus = document.activeElement
  currentPage.value = page
  currentSettings.value = settings
  app = createApp({
    render: () => h(OverlayApp, {
      model: currentPage.value === null ? null : currentPage.value?.model,
      meta: currentPage.value?.meta,
      settings: currentSettings.value,
      onClose,
      runCommand,
    }),
  })
  app.mount(overlay)
  stopFocusTrap = trapFocus(document.getElementById('screenmate-root'))
  overlay.focus()
  void nextTick(settleFocus)
}

export function updateOverlay(page) {
  if (!app) return
  currentPage.value = page
  void nextTick(settleFocus)
}

export function updateOverlaySettings(settings) {
  currentSettings.value = settings
}

export function closeOverlay() {
  if (!app) return
  stopFocusTrap?.()
  stopFocusTrap = null
  app.unmount()
  app = null
  currentPage.value = undefined
  createHost().overlay.hidden = true
  previousFocus?.focus()
  previousFocus = null
}
