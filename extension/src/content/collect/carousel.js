import { normalizeText, readVisibleText } from './label.js'

export function isSlideName(name) {
  return /^\d+\s*\/\s*\d+$/.test(normalizeText(name))
}

export function isSlideBox(el, options) {
  if (el.matches('[aria-roledescription="slide"], .swiper-slide, .slick-slide')) return true
  if (el.getAttribute('role') !== 'group') return false
  const labelledBy = (el.getAttribute('aria-labelledby') ?? '').split(/\s+/)
    .map(id => el.ownerDocument.getElementById(id))
    .filter(node => node && options.isVisible(node))
    .map(node => readVisibleText(node, options)).join(' ')
  const name = labelledBy || el.getAttribute('aria-label') || el.getAttribute('title')
  return isSlideName(name)
}

export function isCarouselControl(el, label, options) {
  if (Array.from(el.classList).some(name => name.startsWith('swiper-button-')
    || name === 'slick-prev' || name === 'slick-next')) return true
  // 짧은 조작 이름만 판별해서 '다음 신청 안내' 같은 본문 링크는 보존한다.
  const koreanName = /^(?:이전|다음)\s*(?:(?:슬라이드|페이지|목록|탭)\s*)?(?:보기)?$/
  const englishName = /^(?:previous|next)(?:\s+(?:slide|page|list))?$/i
  if (koreanName.test(label) || englishName.test(label)) return true
  if (/^새로운\s+(?:뉴스|기사|포토|연재|그래픽)(?:\s+\d+\s*\/\s*\d+)?$/.test(label)) {
    const href = el.getAttribute('href')?.trim() ?? ''
    const realLink = el.matches('a[href], [role="link"]') && href && !href.startsWith('#')
      && /^https?:/i.test(el.href ?? '')
    if (el.matches('button, [role="button"]') || !realLink) return true
  }
  const controlled = (el.getAttribute('aria-controls') ?? '').split(/\s+/)
    .map(id => el.ownerDocument.getElementById(id)).filter(Boolean)
  return controlled.some(target => isSlideBox(target, options))
}
