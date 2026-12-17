import { createApp } from 'vue'
import MenuDrawer from './MenuDrawer.vue'
import css from './drawer.css?inline'

export function mountMenu(container, ctx) {
  const style = document.createElement('style')
  style.textContent = css
  container.getRootNode().append(style)
  const app = createApp(MenuDrawer, { ctx })
  app.mount(container)
  return () => {
    app.unmount()
    style.remove()
  }
}
