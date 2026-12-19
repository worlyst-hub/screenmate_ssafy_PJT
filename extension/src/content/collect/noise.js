const excludedTags = new Set([
  'SCRIPT', 'STYLE', 'NOSCRIPT', 'TEMPLATE', 'SVG', 'IFRAME', 'CANVAS',
])

const noiseName = /(?:^|[\s_-])(?:ads?(?:[\s_-]|$)|advert|banner|sponsor|cookie|consent|gdpr)|광고/i

function isAdMarker(el) {
  return el?.matches('span, small, b, strong, label') && !el.children.length
    && /^(?:AD|광고)$/i.test(el.textContent.trim())
}

function isSmallBox(el) {
  if (el.querySelectorAll('a[href], button, [role="button"], [role="link"], input[type="submit"], input[type="button"], input[type="reset"], summary').length >= 5) {
    return false
  }

  // 입력값과 실행 코드에는 접근하지 않고, 기준 길이에 도달하면 멈춘다.
  let length = 0
  const countText = node => {
    if (length >= 300) return
    if (node.nodeType === 3) {
      length += node.nodeValue.replace(/\s+/g, ' ').trim().length
      return
    }
    if (node.nodeType !== 1 || excludedTags.has(node.tagName)
      || node.matches('input, textarea, select')) return
    for (const child of node.childNodes) countText(child)
  }
  countText(el)
  return length < 300
}

export function isAdvertisement(el) {
  const name = `${el.id} ${el.getAttribute('class') ?? ''}`
  if (/(?:^|[\s_-])(?:cookie|consent|gdpr)/i.test(name) || isAdMarker(el)) return false
  if (/(?:^|[\s_-])(?:ads?(?:[\s_-]|$)|advert|banner|sponsor)|광고/i.test(name)) return true

  // 큰 영역은 보존하고, 표시 바로 다음의 작은 광고 칸만 제외한다.
  if (isAdMarker(el.previousElementSibling)
    && el.matches('div, aside, section, ins, a, img') && isSmallBox(el)) {
    return true
  }

  if (!el.matches('div, aside, section, ins')) return false
  return Array.from(el.children).some(isAdMarker) && isSmallBox(el)
}

export function isNoise(el) {
  if (excludedTags.has(el.tagName) || el.id === 'screenmate-root') return true
  const name = `${el.id} ${el.getAttribute('class') ?? ''}`
  return noiseName.test(name)
    || el.matches('.swiper-slide-duplicate, .slick-cloned')
    || isAdMarker(el)
    || isAdvertisement(el)
}
