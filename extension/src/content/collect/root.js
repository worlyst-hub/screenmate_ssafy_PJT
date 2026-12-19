import { isNoise } from './noise.js'
import { readVisibleText } from './label.js'

const outsideMain = [
  'header', 'footer', 'nav', '[role="banner"]', '[role="contentinfo"]',
  '[role="navigation"]', '[role="dialog"]', '[role="alertdialog"]',
  '[aria-modal="true"]', 'dialog',
].join(', ')

export function findMainRoot(doc, isVisible) {
  const usable = el => {
    for (let current = el; current; current = current.parentElement) {
      if (isNoise(current) || !isVisible(current)
        || current.matches(outsideMain)) return false
    }
    return true
  }
  const main = Array.from(doc.querySelectorAll('main, [role="main"], article'))
    .find(usable)
  if (main) return main

  let largest = doc.body
  let maxLength = 0
  const options = { isVisible, textCache: new WeakMap() }
  for (const child of doc.body?.children ?? []) {
    if (!child.matches('div, section, article, main, form') || !usable(child)) continue
    // 원본 innerText에는 입력칸의 초기 글자도 섞일 수 있어 제외 후 길이를 잰다.
    const length = readVisibleText(child, options).length
    if (length > maxLength) {
      largest = child
      maxLength = length
    }
  }
  return largest
}
