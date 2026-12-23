export function isVisible(el) {
  const doc = el.ownerDocument
  const win = doc.defaultView
  if (!win || !el.isConnected) return false

  for (let current = el; current; current = current.parentElement) {
    if (current.hidden || current.getAttribute('aria-hidden') === 'true') {
      return false
    }
    const style = win.getComputedStyle(current)
    if (style.display === 'none' || style.visibility === 'hidden'
      || style.visibility === 'collapse' || style.opacity === '0') {
      return false
    }
  }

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
  return hasVisibleRect(el.getClientRects())
}
