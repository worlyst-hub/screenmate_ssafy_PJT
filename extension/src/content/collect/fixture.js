import { readFile } from 'node:fs/promises'
import { JSDOM } from 'jsdom'

// 실제 사이트를 복사하지 않은 가상 문서에 jsdom이 제공하지 않는 크기만 보완한다.
export async function loadFixture(t, name, url = 'https://fiction.test/guide') {
  const html = await readFile(new URL(`./fixtures/${name}.html`, import.meta.url), 'utf8')
  const dom = new JSDOM(html, { url })
  t.after(() => dom.window.close())
  dom.window.Element.prototype.getBoundingClientRect = function () {
    return { width: 100, height: 60, left: 0, top: 0, right: 100, bottom: 60 }
  }
  dom.window.Element.prototype.getClientRects = function () {
    return [this.getBoundingClientRect()]
  }
  return dom.window.document
}
