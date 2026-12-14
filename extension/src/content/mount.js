import { createApp, h, shallowRef } from 'vue'
import OverlayApp from './overlay/OverlayApp.vue'

const styles = `
  :host { all: initial !important; position: fixed !important; inset: 0 !important; z-index: 2147483647 !important; display: block !important; pointer-events: none !important; font: 20px/1.5 "Malgun Gothic", "Apple SD Gothic Neo", Arial, sans-serif !important; }
  *, *::before, *::after { box-sizing: border-box; }
  .sm-layout { position: fixed; inset: 0; pointer-events: none; font: 20px/1.5 "Malgun Gothic", "Apple SD Gothic Neo", Arial, sans-serif; }
  .sm-overlay { position: absolute; inset: 0 48px 0 0; overflow: auto; padding: 32px; background: #fff; color: #171717; pointer-events: auto; }
  .sm-overlay[hidden] { display: none; pointer-events: none; }
  .sm-overlay h1 { margin: 0 0 24px; font: 700 32px/1.4 "Malgun Gothic", "Apple SD Gothic Neo", Arial, sans-serif; }
  .sm-overlay button { min-width: 48px; min-height: 48px; padding: 8px 20px; border: 2px solid #171717; border-radius: 8px; background: #fff; color: #171717; font: 700 20px/1.5 "Malgun Gothic", "Apple SD Gothic Neo", Arial, sans-serif; cursor: pointer; }
  .sm-overlay button:focus-visible, .sm-menu button:focus-visible { outline: 3px solid #0645ad; outline-offset: 3px; }
  .sm-menu { position: absolute; top: 50%; right: 0; transform: translateY(-50%); pointer-events: auto; }
  .sm-menu button { min-width: 48px; min-height: 48px; border: 2px solid #171717; border-radius: 8px 0 0 8px; background: #fff; color: #171717; font: 700 20px/1.5 "Malgun Gothic", "Apple SD Gothic Neo", Arial, sans-serif; cursor: pointer; writing-mode: vertical-rl; padding: 12px 8px; }
`

let app = null
const currentPageModel = shallowRef(undefined)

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

export function openOverlay(pageModel, onClose = closeOverlay) {
  if (app) return
  const { overlay } = createHost()
  overlay.hidden = false
  currentPageModel.value = pageModel
  app = createApp({
    render: () => h(OverlayApp, { pageModel: currentPageModel.value, onClose }),
  })
  app.mount(overlay)
}

export function updateOverlay(pageModel) {
  if (app) currentPageModel.value = pageModel
}

export function closeOverlay() {
  if (!app) return
  app.unmount()
  app = null
  currentPageModel.value = undefined
  createHost().overlay.hidden = true
}
