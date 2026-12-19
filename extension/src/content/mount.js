import { createApp, h, shallowRef } from 'vue'
import OverlayApp from './overlay/OverlayApp.vue'
import { styles } from './overlay/styles.js'

let app = null
const currentPage = shallowRef(undefined)
const currentSettings = shallowRef(null)
let previousFocus = null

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
  overlay.focus()
}

export function updateOverlay(page) {
  if (app) currentPage.value = page
}

export function updateOverlaySettings(settings) {
  currentSettings.value = settings
}

export function closeOverlay() {
  if (!app) return
  app.unmount()
  app = null
  currentPage.value = undefined
  createHost().overlay.hidden = true
  previousFocus?.focus()
  previousFocus = null
}
