import { createApp } from 'vue'
import OverlayApp from './overlay/OverlayApp.vue'

const styles = `
  :host {
    all: initial !important;
    position: fixed !important;
    inset: 0 !important;
    z-index: 2147483647 !important;
    display: block !important;
    font: 20px/1.5 "Malgun Gothic", "Apple SD Gothic Neo", Arial, sans-serif !important;
  }
  *, *::before, *::after { box-sizing: border-box; }
  .sm-layout {
    all: initial;
    position: fixed;
    inset: 0;
    display: flex;
    background: #fff;
    color: #171717;
    font: 20px/1.5 "Malgun Gothic", "Apple SD Gothic Neo", Arial, sans-serif;
  }
  .sm-overlay {
    flex: 1;
    min-width: 0;
    padding: 32px;
    overflow: auto;
    font: inherit;
  }
  .sm-overlay h1 {
    margin: 0 0 24px;
    color: inherit;
    font: 700 32px/1.4 "Malgun Gothic", "Apple SD Gothic Neo", Arial, sans-serif;
  }
  .sm-overlay button {
    min-width: 48px;
    min-height: 48px;
    padding: 8px 20px;
    border: 2px solid #171717;
    border-radius: 8px;
    background: #fff;
    color: #171717;
    font: 700 20px/1.5 "Malgun Gothic", "Apple SD Gothic Neo", Arial, sans-serif;
    cursor: pointer;
  }
  .sm-overlay button:focus-visible { outline: 3px solid #0645ad; outline-offset: 3px; }
  .sm-menu { flex: 0 0 auto; }
`

export function mountOverlay(onClose) {
  const host = document.createElement('div')
  host.id = 'screenmate-root'
  const shadow = host.attachShadow({ mode: 'open' })
  const style = document.createElement('style')
  style.textContent = styles
  const layout = document.createElement('div')
  layout.className = 'sm-layout'
  const overlay = document.createElement('main')
  overlay.className = 'sm-overlay'
  const menu = document.createElement('aside')
  menu.className = 'sm-menu'
  menu.setAttribute('aria-label', 'ScreenMate 메뉴 영역')
  layout.append(overlay, menu)
  shadow.append(style, layout)
  document.documentElement.append(host)

  const app = createApp(OverlayApp, { onClose })
  app.mount(overlay)

  return () => {
    app.unmount()
    host.remove()
  }
}
