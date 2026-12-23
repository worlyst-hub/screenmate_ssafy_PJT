import { normalizeText } from './label.js'
import { maskText } from './mask.js'
import { isNoise } from './noise.js'

const navigation = 'nav, header, [role="navigation"]'
const dialog = 'dialog, [role="dialog"], [role="alertdialog"], [aria-modal="true"]'
const tools = /지원\s*목록|글자\s*크기|화면\s*크기|언어|외국어|for\s*foreigners|language|font\s*size|화면\s*(?:설정|제어)|다크\s*모드/i
const clean = text => maskText(normalizeText(text)).slice(0, 80)
const allowed = el => {
  if (el.closest(`${dialog}, [inert], [aria-disabled="true"]`) || el.matches(':disabled, [disabled]')) return false
  for (let parent = el; parent; parent = parent.parentElement) {
    if (isNoise(parent)) return false
  }
  return true
}

// 펼침 버튼은 누르지 않는다. 닫힌 메뉴의 링크 글자와 주소만 화면용으로 기억한다.
export function collectMenus(candidates) {
  const menus = []
  const buttons = new Set()
  for (const { el, label, dialog: inDialog } of candidates) {
    if (menus.length >= 10) break
    if (inDialog || !el.matches('button[aria-expanded], [role="button"][aria-expanded]')
      || !el.closest(navigation) || !allowed(el) || !label || tools.test(label)) continue
    const controlled = (el.getAttribute('aria-controls') ?? '').split(/\s+/)
      .map(id => el.ownerDocument.getElementById(id)).filter(Boolean)
    const li = el.closest('li')
    const boxes = [...controlled, el.nextElementSibling,
      ...Array.from(li?.children ?? []).filter(child => child !== el && !child.contains(el))]
      .filter(box => box && !box.contains(el) && allowed(box))
    let items = []
    for (const box of new Set(boxes)) {
      const seen = new Set()
      const links = [...box.querySelectorAll('a[href]')].flatMap(link => {
        const raw = link.getAttribute('href')?.trim()
        if (!raw || raw.startsWith('#') || !allowed(link)
          || link.querySelector('input, textarea, select')) return []
        const label = clean(link.textContent)
        const href = link.href
        const key = `${label}\n${href}`
        if (!label || !/^https?:/i.test(href) || seen.has(key)) return []
        seen.add(key)
        return [{ el: link, label, href }]
      })
      if (links.length >= 2) {
        items = links.slice(0, 30)
        break
      }
    }
    if (!items.length) continue
    menus.push({ title: clean(label), items })
    buttons.add(el)
  }
  return { menus, buttons }
}
