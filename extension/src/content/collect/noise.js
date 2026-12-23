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
  // 사용자 정의 태그는 조각이 정확히 광고 낱말일 때만 제외한다(address·add 등은 보존).
  if (el.localName.includes('-')
    && el.localName.split('-').some(part => /^(?:ad|ads|advert|advertisement)$/i.test(part))) return true
  const name = adName(el)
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

// type_ad·has_ad처럼 "광고 칸이 섞여 있다"는 수식어만 붙은 큰 묶음(링크 5개 이상)은
// 광고 상자가 아니다. 예: 서비스 바로가기 줄 끝에 광고 하나가 붙은 경우
const adModifier = /(?:^|\s)(?:type|is|has|with)[_-]ads?(?=\s|$)/i
const actionLinks = 'a[href], button, [role="button"], [role="link"]'

function adName(el) {
  const name = `${el.id} ${el.getAttribute('class') ?? ''}`
  if (adModifier.test(name) && el.querySelectorAll(actionLinks).length >= 5) {
    return name.replace(new RegExp(adModifier.source, 'gi'), ' ')
  }
  return name
}

export function isNoise(el) {
  if (excludedTags.has(el.tagName) || el.id === 'screenmate-root') return true
  const name = adName(el)
  return noiseName.test(name)
    || el.matches('.swiper-slide-duplicate, .slick-cloned')
    || isAdMarker(el)
    || isAdvertisement(el)
}
