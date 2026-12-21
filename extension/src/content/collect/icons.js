import { readVisibleText } from './label.js'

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
    if (width <= 0 || height <= 0) continue
    const small = width <= 64 && height <= 64
    // 이름 뒤에 붙은 화살표(›, ▶) 같은 장식은 아이콘으로 쓰지 않는다.
    if (node !== el && el.textContent.trim()) {
      const box = el.getBoundingClientRect()
      if (left > box.left + box.width / 2) continue
    }
    if (small && node.matches('img')) {
      const src = safeUrl(node.currentSrc || node.src)
      if (src) return { type: 'image', src }
    }
    if (small && node.matches('svg')) {
      const svg = new doc.defaultView.XMLSerializer().serializeToString(node)
      if (svg.length <= 20000) return { type: 'image', src: `data:image/svg+xml,${encodeURIComponent(svg)}` }
    }
    const style = doc.defaultView.getComputedStyle(node)
    const sprite = (style, width, height) => {
      const match = style.backgroundImage?.match(/^url\(["']?(.*?)["']?\)$/)
      const src = match && safeUrl(match[1])
      return src && width > 0 && height > 0 && width <= 64 && height <= 64
        ? { type: 'sprite', src, position: style.backgroundPosition,
          size: style.backgroundSize, width, height } : null
    }
    const background = sprite(style, width, height)
    if (background) return background
    if (!style.backgroundImage || style.backgroundImage === 'none') {
      for (const pseudo of ['::before', '::after']) {
        const decoration = doc.defaultView.getComputedStyle(node, pseudo)
        // 빈 문자열 content도 실제로 생성되는 가상 요소다. none/normal은 제외한다.
        if (!decoration.content || /^(none|normal)$/.test(decoration.content)
          || decoration.display === 'none' || decoration.visibility === 'hidden'
          || decoration.opacity === '0') continue
        const icon = sprite(decoration, parseFloat(decoration.width), parseFloat(decoration.height))
        if (icon) return icon
      }
    }
  }
  return null
}

export function actionIcon(el, options) {
  return readIcon(el, options) ?? readIcon(el.previousElementSibling?.matches('img, svg, span, i')
    ? el.previousElementSibling : null, options)
}

export function shortcutElements(candidates, icons, options = {}) {
  const eligible = candidates.filter(candidate => candidate.kind === 'link'
    && candidate.label && Array.from(candidate.label).length <= 8
    && readVisibleText(candidate.el, options) && icons.has(candidate.el) && !candidate.dialog
    // 줄 끝에 붙은 광고 칸(AD 표시가 든 링크)은 바로가기가 아니다.
    && !Array.from(candidate.el.querySelectorAll('span, small, b, strong, em, i'))
      .some(node => !node.children.length && /^(?:AD|광고)$/i.test(node.textContent.trim())))
  const result = new Set()
  // 아이콘 줄은 모양이 같은 링크의 반복이다(태그·class·부모 태그가 같음). 옆의 도구 버튼은 섞지 않는다.
  const shape = el => `${el.tagName}.${el.getAttribute('class') ?? ''}<${el.parentElement?.tagName ?? ''}`
  for (const candidate of eligible) {
    for (let box = candidate.el.parentElement; box && !box.matches('body, main'); box = box.parentElement) {
      const members = eligible.filter(item => box.contains(item.el) && shape(item.el) === shape(candidate.el))
      const links = candidates.filter(item => item.kind === 'link' && box.contains(item.el))
      // 줄 끝의 "펼침" 버튼·광고 한두 개는 허용한다. 기사 제목이 섞인 언론사 묶음처럼
      // 맞지 않는 링크가 많을 때만 바로가기 줄이 아니다.
      const misfits = links.filter(item => Array.from(item.label).length > 8
        || (shape(item.el) === shape(candidate.el) && !eligible.includes(item)))
      const mixed = misfits.length > Math.max(2, Math.floor(members.length / 4))
      if (!mixed && members.length >= 4 && members.length <= 16) {
        members.forEach(item => result.add(item.el))
        break
      }
    }
  }
  return result
}
