import { readVisibleText } from './label.js'

export const isAccountLabel = label => /(?:로그인|회원가입|아이디\s*찾기|비밀번호\s*찾기|log\s*in|sign\s*(?:in|up))$/i.test(label)
export const temperaturePattern = /-?\d+(?:\.\d+)?\s*(?:°(?:\s*C)?|℃|˚\s*C)/i

// 개수 제한 전의 같은 구역을 살핀다. 단서가 부족하면 이름만으로 추측하지 않는다.
export function sectionRole({ box, candidates }, options, shortcuts = new Set()) {
  if (!candidates.length) return 'other'
  if (candidates.every(item => shortcuts.has(item.el))) return 'shortcut'
  if (candidates.every(item => isAccountLabel(item.label))) return 'account'
  const links = candidates.filter(item => item.kind === 'link')
  if (!links.length) return 'other'
  const read = el => readVisibleText(el, options)
  const texts = links.map(item => item.label)
  if (links.length >= 3 && texts.filter(text => /(?:할\s*때|하려면)(?:\s|$|[.?!])/.test(text)).length >= links.length * 0.6) return 'guide'

  // 항목 밖의 가격·할인을 전체 목록의 모든 상품에 나누어 붙이지 않는다.
  const cards = links.map(({ el }) => {
    const item = el.closest('li, article')
    if (item && box.contains(item)) return item
    const parent = el.parentElement
    return parent !== box && box.contains(parent)
      && parent.querySelectorAll('a[href], [role="link"]').length === 1 ? parent : el
  })
  const product = cards.map(read).filter(text => [
    /\d[\d,]*\s*원/.test(text), /\d+(?:\.\d+)?\s*%/.test(text),
    /(?:별점|평점|리뷰|후기)\s*[:：]?\s*\d|[★⭐]\s*\d/.test(text),
  ].filter(Boolean).length >= 2)
  if (links.length >= 2 && product.length === links.length) return 'product'

  // 목록 바로 위의 탭도 같은 구역 안에서만 찾는다.
  let region = box
  while (region.parentElement && !region.matches('section, article, aside, main, body, [role="region"]')
    && !region.querySelector('[role="tablist"]')) region = region.parentElement
  const hasTabs = [...region.querySelectorAll('[role="tablist"]')].some(options.isVisible)
  const photos = cards.filter(card => [...card.querySelectorAll('img')].some(img => {
    if (!options.isVisible(img)) return false
    const rect = img.getBoundingClientRect()
    return rect.width > 64 && rect.height > 40
  }))
  if (links.length >= 6 && photos.length === links.length && hasTabs) return 'feed'

  const average = texts.reduce((sum, text) => sum + Array.from(text).length, 0) / links.length
  const imageOnly = links.every(({ el }) => !read(el) && el.querySelector('img, svg'))
  const points = links.map(({ el }) => el.getBoundingClientRect())
  let grid = new Set(points.map(rect => rect.left)).size >= 2 && new Set(points.map(rect => rect.top)).size >= 2
  for (let parent = links[0].el.parentElement; parent && box.contains(parent); parent = parent.parentElement) {
    if (links.every(item => parent.contains(item.el))
      && box.ownerDocument.defaultView.getComputedStyle(parent).display.includes('grid')) grid = true
    if (parent === box) break
  }
  if (links.length >= 6 && grid && (average <= 4 || imageOnly)) return 'directory'
  if (links.length >= 3 && average >= 15) return 'headline'
  return 'other'
}
