import { readVisibleText } from './label.js'
import { maskText } from './mask.js'
import { readIcon } from './icons.js'

export function collectInfo(doc, options, sensitiveElements, sectionElements) {
  const accepted = []
  for (const el of doc.querySelectorAll('section, article, aside, div, li, [role="region"]')) {
    if (!options.isVisible(el) || el.closest('dialog, [role="dialog"], [aria-modal="true"]')
      || accepted.some(item => item.el.contains(el))
      || sensitiveElements.some(input => el.contains(input))) continue
    const { width, height } = el.getBoundingClientRect()
    if (width <= 0 || height <= 0 || width > 480 || height > 320) continue
    const text = maskText(readVisibleText(el, options))
    if (text.length > 80 || !/\d/.test(text)) continue
    const controls = [...el.querySelectorAll('a[href], button, [role="button"], [role="tab"]')]
      .filter(options.isVisible)
    if (controls.length > 2) continue
    // 링크 안에 든 상자(기사·영상 카드)는 정보가 아니라 읽을거리다.
    if (el.parentElement?.closest('a[href], button, [role="button"]')) continue
    // 제목은 h2~h4(스크린 리더용으로 숨긴 제목 포함)를 먼저, 없으면 보이는 strong.
    const heading = el.querySelector('h2, h3, h4')
      ?? [...el.querySelectorAll('strong')].find(options.isVisible)
    const title = maskText(heading ? (readVisibleText(heading, options) || heading.textContent.trim())
      : el.getAttribute('aria-label') ?? '')
    // 정보 상자 이름은 짧다(날씨·증시·오늘 경기). 긴 제목이나 링크 안 제목은 기사·글 제목이다.
    if (!title || Array.from(title).length > 12 || heading?.closest('a[href]')) continue
    const rows = [...el.querySelectorAll('tr')].filter(options.isVisible)
      .map(row => [...row.children].map(cell => maskText(readVisibleText(cell, options))))
    const section = sectionElements.find(item => item.box.contains(el))
    accepted.push({ el, data: { title, lines: [text], rows,
      icon: readIcon(el, options), section: section?.key ?? null } })
  }
  // 화면 위에서부터 (DOM 순서는 왼쪽 열이 먼저라 오른쪽 위 상자가 뒤로 밀릴 수 있다)
  const top = item => item.el.getBoundingClientRect().top
  return accepted.sort((a, b) => top(a) - top(b)).map(item => item.data)
}
