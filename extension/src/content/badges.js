// Keep a number tied to the original DOM node until the user closes this mode.
export function showBadges(container, actions) {
  const layer = document.createElement('div')
  layer.setAttribute('aria-hidden', 'true')
  layer.style.pointerEvents = 'none'
  container.prepend(layer)
  const nodes = new Map([...document.querySelectorAll('[data-sm-id]')].map(el => [el.dataset.smId, el]))
  const targets = actions.flatMap(({ id, no }) => {
    const el = nodes.get(id)
    if (!el) return []
    const badge = document.createElement('span')
    badge.textContent = String(no)
    badge.style.cssText = 'position:fixed;box-sizing:border-box;width:32px;height:32px;border:2px solid #111;border-radius:50%;background:#ffdf38;color:#111;font:bold 18px/28px system-ui;text-align:center;box-shadow:0 0 0 2px white'
    layer.append(badge)
    return [{ el, badge, id, no }]
  })
  let frame
  function draw() {
    frame = null
    const placed = []
    for (const { el, badge, id } of targets) {
      badge.hidden = true
      if (!el.isConnected || el.dataset.smId !== id || el.matches(':disabled,[aria-disabled=true]')) continue
      const r = el.getBoundingClientRect()
      if (!r.width || !r.height || r.bottom <= 0 || r.right <= 0 || r.top >= innerHeight || r.left >= innerWidth) continue
      if (el.checkVisibility && !el.checkVisibility({ opacityProperty: true, visibilityProperty: true })) continue
      for (const x of [r.left - 16, r.right - 16, r.left + 20]) {
        const left = Math.max(2, Math.min(innerWidth - 34, x))
        const top = Math.max(2, Math.min(innerHeight - 34, r.top - 12))
        if (placed.some(pos => Math.abs(pos.left - left) < 36 && Math.abs(pos.top - top) < 36)) continue
        placed.push({ left, top })
        Object.assign(badge.style, { left: left + 'px', top: top + 'px' })
        badge.hidden = false
        break
      }
    }
  }
  function schedule() {
    if (frame == null) frame = requestAnimationFrame(draw)
  }
  const observer = new MutationObserver(schedule)
  observer.observe(document.body, { subtree: true, attributes: true, childList: true })
  window.addEventListener('scroll', schedule, true)
  window.addEventListener('resize', schedule)
  draw()
  return {
    resolve(no) {
      draw()
      const target = targets.find(item => item.no === no && !item.badge.hidden)
      if (target && [...document.querySelectorAll('[data-sm-id]')].find(el => el.dataset.smId === target.id) === target.el) return target.id
    },
    close() {
      observer.disconnect()
      window.removeEventListener('scroll', schedule, true)
      window.removeEventListener('resize', schedule)
      if (frame != null) cancelAnimationFrame(frame)
      layer.remove()
    },
  }
}
