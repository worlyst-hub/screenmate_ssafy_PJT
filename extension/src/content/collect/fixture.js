import { readFile } from 'node:fs/promises'
import { JSDOM } from 'jsdom'

// jsdom에 없는 가상 요소 계산은 픽스처의 단순 CSS 규칙만으로 대신한다.
export function mockPseudoStyles(win) {
  const computed = win.getComputedStyle.bind(win)
  win.getComputedStyle = (el, pseudo) => {
    if (!pseudo) return computed(el)
    const style = win.document.createElement('span').style
    style.content = 'none'
    style.backgroundImage = 'none'
    for (const sheet of win.document.styleSheets) {
      for (const rule of sheet.cssRules) {
        const selectors = rule.selectorText?.split(',') ?? []
        if (selectors.some(selector => selector.trim().endsWith(pseudo)
          && el.matches(selector.trim().slice(0, -pseudo.length)))) {
          style.cssText += rule.style.cssText
        }
      }
    }
    return style
  }
}

// 실제 사이트를 복사하지 않은 가상 문서에 jsdom이 제공하지 않는 크기만 보완한다.
export async function loadFixture(t, name, url = 'https://fiction.test/guide') {
  const html = await readFile(new URL(`./fixtures/${name}.html`, import.meta.url), 'utf8')
  const dom = new JSDOM(html, { url })
  t.after(() => dom.window.close())
  mockPseudoStyles(dom.window)
  dom.window.Element.prototype.getBoundingClientRect = function () {
    return { width: 100, height: 60, left: 0, top: 0, right: 100, bottom: 60 }
  }
  dom.window.Element.prototype.getClientRects = function () {
    return [this.getBoundingClientRect()]
  }
  return dom.window.document
}
