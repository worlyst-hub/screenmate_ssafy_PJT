import test from 'node:test'
import assert from 'node:assert/strict'
import { loadFixture } from './fixture.js'
import { isVisible } from './visible.js'
import { collectPage } from './index.js'

async function contentsPage(t, html) {
  const doc = await loadFixture(t, 'news')
  doc.body.innerHTML = html
  const rects = doc.defaultView.Element.prototype.getClientRects
  doc.defaultView.Element.prototype.getClientRects = function () {
    return doc.defaultView.getComputedStyle(this).display === 'contents' ? [] : rects.call(this)
  }
  return doc
}

test('T-35 contents와 중첩 contents 안의 본문·링크를 수집한다', async t => {
  const doc = await contentsPage(t, `<main><div style="display:contents" id="outer">
    <div style="display:contents"><h1>마을 소식</h1><p>주민을 위한 새로운 도서관이 문을 열었습니다.</p>
    <a href="/news/1">도서관 이용 안내</a></div></div></main>`)
  assert.equal(isVisible(doc.querySelector('#outer')), true)
  const { model } = await collectPage({ doc })
  assert.ok(model.actions.some(item => item.label === '도서관 이용 안내'))
  assert.match(JSON.stringify(model.blocks), /새로운 도서관/)
})

test('T-35 contents의 직접 글자는 실제 글자 영역이 있을 때만 보인다', async t => {
  const doc = await contentsPage(t, '<div style="display:contents">안내 글</div>')
  const el = doc.body.firstElementChild
  let rects = [{ width: 50, height: 20, left: 0, top: 0 }]
  doc.defaultView.Range.prototype.getClientRects = () => rects
  assert.equal(isVisible(el), true)
  rects = []
  assert.equal(isVisible(el), false)
  rects = [{ width: 50, height: 20, left: -100, top: 0 }]
  assert.equal(isVisible(el), false)
  el.textContent = '   '
  rects = [{ width: 50, height: 20, left: 0, top: 0 }]
  assert.equal(isVisible(el), false)
})

test('T-35 숨긴 조상·자식, 빈 contents와 일반 요소의 기존 판단을 유지한다', async t => {
  const doc = await contentsPage(t, '<section><div style="display:contents"><span>글자</span></div></section>')
  const parent = doc.querySelector('section')
  const el = doc.querySelector('div')
  const child = doc.querySelector('span')
  for (const target of [parent, el, child]) {
    for (const [name, value] of [['hidden', ''], ['aria-hidden', 'true'], ['style', 'display:none'],
      ['style', 'visibility:hidden'], ['style', 'visibility:collapse'], ['style', 'opacity:0']]) {
      const before = target.getAttribute(name)
      target.setAttribute(name, value)
      assert.equal(isVisible(el), false, `${target.tagName}: ${name}=${value}`)
      if (before === null) target.removeAttribute(name)
      else target.setAttribute(name, before)
    }
  }
  child.getClientRects = () => [{ width: 100, height: 20, left: -200, top: 0 }]
  assert.equal(isVisible(el), false)
  child.remove()
  assert.equal(isVisible(el), false)
  el.style.display = 'block'
  el.getClientRects = () => []
  el.innerHTML = '<span>보이는 자식</span>'
  assert.equal(isVisible(el), false)
  el.remove()
  assert.equal(isVisible(el), false)
})
