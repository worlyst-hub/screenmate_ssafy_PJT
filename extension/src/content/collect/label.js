import { isNoise } from './noise.js'
import { isVisible } from './visible.js'
import { maskText } from './mask.js'

export function normalizeText(text) {
  return String(text ?? '').replace(/\s+/g, ' ').trim()
}

export function stripSelectionState(text) {
  return normalizeText(text).replace(/(?:\s*(?:선택됨|현재\s*선택)|\s+selected)$/i, '').trim()
}

export function readVisibleText(el, options = {}) {
  const visible = options.isVisible ?? isVisible
  const cache = options.textCache
  if (cache?.has(el)) return cache.get(el)
  if (isNoise(el) || !visible(el) || el.matches('input, textarea, select')) {
    return ''
  }

  const parts = []
  for (const child of el.childNodes) {
    if (child.nodeType === 3) parts.push(child.nodeValue)
    else if (child.nodeType === 1) parts.push(readVisibleText(child, options))
  }
  const text = normalizeText(parts.join(' '))
  cache?.set(el, text)
  return text
}

export function getLabel(el, options = {}) {
  const doc = el.ownerDocument
  const visible = options.isVisible ?? isVisible
  const labelledBy = () => (el.getAttribute('aria-labelledby') ?? '')
    .split(/\s+/)
    .map(id => doc.getElementById(id))
    .filter(Boolean)
    .map(label => readVisibleText(label, options))
    .join(' ')
  const imageAlt = () => Array.from(el.querySelectorAll('img[alt]'))
    .filter(img => visible(img) && !isNoise(img))
    .map(img => img.getAttribute('alt'))
    .join(' ')

  const candidates = [
    () => readVisibleText(el, options),
    () => el.getAttribute('aria-label'),
    labelledBy,
    () => el.getAttribute('title'),
    imageAlt,
    // 입력칸의 값에는 접근하지 않고 조작 버튼의 표시용 속성만 읽는다.
    () => el.matches('input[type="button"], input[type="submit"], input[type="reset"]')
      ? el.getAttribute('value') : '',
  ]
  for (const read of candidates) {
    const raw = normalizeText(read())
    const label = el.matches('button, [role="button"], [role="tab"], a, input[type="button"], input[type="submit"], input[type="reset"]')
      ? stripSelectionState(raw) : raw
    // 먼저 가려야 길이 제한 경계에 걸친 연락처도 일부가 노출되지 않는다.
    if (label) return maskText(label).slice(0, 80)
  }
  return ''
}
