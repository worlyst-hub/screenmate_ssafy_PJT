const CIRCLE_MARGIN = 8
const DRAWER_MARGIN = 12
const DRAWER_GAP = 12

const clamp = (value, min, max) => Math.min(Math.max(value, min), max)

// 좌표는 원의 중심이다. 원보다 작은 창에서는 해당 축의 가운데에 둔다.
export function clampCircle({ x, y, size, viewport }) {
  const inset = size / 2 + CIRCLE_MARGIN
  const fit = (value, length) => length < inset * 2
    ? length / 2
    : clamp(value, inset, length - inset)
  return { x: fit(x, viewport.width), y: fit(y, viewport.height) }
}

export function placeDrawer({ x, y, size, drawer, viewport }) {
  const center = clampCircle({ x, y, size, viewport })
  const below = Math.max(0, viewport.height - CIRCLE_MARGIN - center.y - size / 2 - DRAWER_GAP)
  const above = Math.max(0, center.y - size / 2 - DRAWER_GAP - CIRCLE_MARGIN)
  const direction = below >= drawer.height || below >= above ? 'down' : 'up'
  const maxHeight = direction === 'down' ? below : above
  const height = Math.min(drawer.height, maxHeight)
  const width = Math.min(drawer.width, Math.max(0, viewport.width - DRAWER_MARGIN * 2))
  return {
    left: clamp(center.x - width / 2, DRAWER_MARGIN, Math.max(DRAWER_MARGIN, viewport.width - DRAWER_MARGIN - width)),
    top: direction === 'down' ? center.y + size / 2 + DRAWER_GAP : center.y - size / 2 - DRAWER_GAP - height,
    maxHeight,
    direction,
  }
}
