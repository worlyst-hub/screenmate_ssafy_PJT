export function readIcon(el, options) {
  if (!el) return null
  const doc = el.ownerDocument
  const safeUrl = value => {
    try {
      const url = new URL(value, doc.baseURI)
      return /^(https?:|data:)$/.test(url.protocol) ? url.href : null
    } catch { return null }
  }
  for (const node of [el, ...el.querySelectorAll('img, svg, span, i')]) {
    if (!options.isVisible(node)) continue
    const { width, height, left } = node.getBoundingClientRect()
    if (width <= 0 || height <= 0 || width > 64 || height > 64) continue
    // 이름 뒤에 붙은 화살표(›, ▶) 같은 장식은 아이콘으로 쓰지 않는다.
    if (node !== el && el.textContent.trim()) {
      const box = el.getBoundingClientRect()
      if (left > box.left + box.width / 2) continue
    }
    if (node.matches('img')) {
      const src = safeUrl(node.currentSrc || node.src)
      if (src) return { type: 'image', src }
    }
    if (node.matches('svg')) {
      const svg = new doc.defaultView.XMLSerializer().serializeToString(node)
      if (svg.length <= 20000) return { type: 'image', src: `data:image/svg+xml,${encodeURIComponent(svg)}` }
    }
    const style = doc.defaultView.getComputedStyle(node)
    const match = style.backgroundImage.match(/^url\(["']?(.*?)["']?\)$/)
    const src = match && safeUrl(match[1])
    if (src) return { type: 'sprite', src, position: style.backgroundPosition,
      size: style.backgroundSize, width, height }
  }
  return null
}

export function actionIcon(el, options) {
  return readIcon(el, options) ?? readIcon(el.previousElementSibling?.matches('img, svg, span, i')
    ? el.previousElementSibling : null, options)
}

export function shortcutElements(candidates, icons) {
  const eligible = candidates.filter(candidate => candidate.kind === 'link'
    && Array.from(candidate.label).length <= 8 && icons.has(candidate.el) && !candidate.dialog)
  const result = new Set()
  // 아이콘 줄은 모양이 같은 링크의 반복이다(태그·class·부모 태그가 같음). 옆의 도구 버튼은 섞지 않는다.
  const shape = el => `${el.tagName}.${el.getAttribute('class') ?? ''}<${el.parentElement?.tagName ?? ''}`
  for (const candidate of eligible) {
    for (let box = candidate.el.parentElement; box && !box.matches('body, main'); box = box.parentElement) {
      const members = eligible.filter(item => box.contains(item.el) && shape(item.el) === shape(candidate.el))
      if (members.length >= 4 && members.length <= 16) {
        members.forEach(item => result.add(item.el))
        break
      }
    }
  }
  return result
}
