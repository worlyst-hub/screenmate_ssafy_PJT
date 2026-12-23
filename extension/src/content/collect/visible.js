function isHidden(el, win) {
  for (let current = el; current; current = current.parentElement) {
    if (current.hidden || current.getAttribute('aria-hidden') === 'true') {
      return true
    }
    const style = win.getComputedStyle(current)
    if (style.display === 'none' || style.visibility === 'hidden'
      || style.visibility === 'collapse' || style.opacity === '0') {
      return true
    }
  }
  return false
}

const overlaps = (a, b) => a.width > 0 && a.height > 0 && b.width > 0 && b.height > 0
  && a.left < b.left + b.width && a.left + a.width > b.left
  && a.top < b.top + b.height && a.top + a.height > b.top

function isHorizontalCell(el, rects, hasVisibleRect, win) {
  for (let box = el.parentElement; box && !box.matches('body, html'); box = box.parentElement) {
    if (!/^(hidden|clip|auto|scroll)$/.test(win.getComputedStyle(box).overflowX)) continue
    const boxRects = Array.from(box.getClientRects()).filter(rect => hasVisibleRect([rect]))
    if (!boxRects.length) continue
    for (let cell = el; cell !== box; cell = cell.parentElement) {
      const peers = Array.from(cell.parentElement.children).filter(peer => peer.tagName === cell.tagName)
      if (peers.length < 3) continue
      // 칸 밖으로 따로 밀어 둔 읽기용 글자나 숨김 메뉴는 복원하지 않는다.
      if (!Array.from(cell.getClientRects()).some(cellRect => rects.some(rect => overlaps(rect, cellRect)))) continue
      if (peers.some(peer => peer !== cell && !isHidden(peer, win)
        && Array.from(peer.getClientRects()).some(rect => hasVisibleRect([rect])
          && boxRects.some(boxRect => overlaps(rect, boxRect))))) return true
    }
  }
  return false
}

export function isVisible(el) {
  const doc = el.ownerDocument
  const win = doc.defaultView
  if (!win || !el.isConnected || isHidden(el, win)) return false

  const root = doc.documentElement
  const width = Math.max(root.scrollWidth, doc.body?.scrollWidth ?? 0, win.innerWidth)
  const height = Math.max(root.scrollHeight, doc.body?.scrollHeight ?? 0, win.innerHeight)

  // 접힌 화면 아래의 본문도 읽되, 문서 바깥으로 밀어 둔 요소는 제외한다.
  const hasVisibleRect = rects => Array.from(rects).some(rect => {
    const left = rect.left + win.scrollX
    const top = rect.top + win.scrollY
    return rect.width > 0 && rect.height > 0
      && left + rect.width > 0 && top + rect.height > 0
      && left < width && top < height
  })

  // contents는 자기 상자가 없으므로 자식 상자나 직접 그려지는 글자로 판단한다.
  if (win.getComputedStyle(el).display === 'contents') {
    for (const node of el.childNodes) {
      if (node.nodeType === 1 && isVisible(node)) return true
      if (node.nodeType === 3 && node.textContent.trim()) {
        const range = doc.createRange()
        range.selectNodeContents(node)
        if (hasVisibleRect(range.getClientRects())) return true
      }
    }
    return false
  }
  const rects = Array.from(el.getClientRects())
  if (hasVisibleRect(rects)) return true
  // 보통 요소는 위에서 반환한다. 세로는 문서 안이고 좌우만 벗어난 경우에만 목록을 살핀다.
  const horizontal = rects.filter(rect => rect.width > 0 && rect.height > 0
    && rect.top + win.scrollY + rect.height > 0 && rect.top + win.scrollY < height
    && (rect.left + win.scrollX + rect.width <= 0 || rect.left + win.scrollX >= width))
  return horizontal.length > 0 && isHorizontalCell(el, horizontal, hasVisibleRect, win)
}
