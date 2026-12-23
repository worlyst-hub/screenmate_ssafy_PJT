import test from 'node:test'
import assert from 'node:assert/strict'
import { loadFixture } from './fixture.js'
import { isVisible } from './visible.js'
import { collectPage } from './index.js'
import { runCommand } from '../executor.js'

function place(el, left, top = 20, width = 100, height = 40) {
  el.getBoundingClientRect = () => ({ left, top, width, height, right: left + width, bottom: top + height })
}

async function carouselPage(t) {
  const doc = await loadFixture(t, 'public-guide')
  doc.body.innerHTML = `<main><div id="window" style="overflow-x:hidden"><ul>
    ${[0, 1, 2, 2].map((n, i) => `<li><a id="item${i}" href="/guide/${n}">생활 안내 ${n}</a></li>`).join('')}
    </ul></div></main>`
  place(doc.querySelector('#window'), 10, 10, 280, 80)
  place(doc.querySelector('ul'), -1200, 10, 4000, 80)
  for (const [i, cell] of [...doc.querySelectorAll('li')].entries()) {
    place(cell, [20, -1100, 2100, 2300][i])
    place(cell.firstElementChild, [20, -1100, 2100, 2300][i])
  }
  return doc
}

test('T-40 1차: 좌우 목록의 화면 밖 칸은 좁은 창에서도 수집하고 중복 없이 실행한다', async t => {
  const doc = await carouselPage(t)
  for (const width of [1900, 360]) {
    Object.defineProperty(doc.defaultView, 'innerWidth', { value: width, configurable: true })
    for (const overflow of ['hidden', 'clip', 'auto', 'scroll']) {
      doc.querySelector('#window').style.overflowX = overflow
      assert.equal(isVisible(doc.querySelector('#item1')), true, `${width}/${overflow}/왼쪽`)
      assert.equal(isVisible(doc.querySelector('#item2')), true, `${width}/${overflow}/오른쪽`)
    }
    const { model } = await collectPage({ doc })
    assert.deepEqual(model.actions.map(action => action.label), ['생활 안내 0', '생활 안내 1', '생활 안내 2'])
    assert.deepEqual(model.actions.map(action => action.no), [1, 2, 3])
    const link = doc.querySelector('#item2')
    let clicks = 0
    link.addEventListener('click', event => { event.preventDefault(); clicks++ }, { once: true })
    assert.equal((await runCommand({ action: 'OPEN', target: link.dataset.smId }, { doc })).ok, true)
    assert.equal(clicks, 1)
    assert.equal(doc.querySelector('#item3').hasAttribute('data-sm-id'), false)
  }
})

test('T-40 1차: 화면 밖 메뉴·숨김 글자·세로 이탈·숨김 조상은 목록 예외로 복원하지 않는다', async t => {
  const doc = await carouselPage(t)
  const link = doc.querySelector('#item2')
  for (const [name, value] of [['hidden', ''], ['aria-hidden', 'true'], ['style', 'display:none'],
    ['style', 'visibility:hidden'], ['style', 'opacity:0']]) {
    link.parentElement.setAttribute(name, value)
    assert.equal(isVisible(link), false, name)
    link.parentElement.removeAttribute(name)
  }
  place(link, -9999)
  assert.equal(isVisible(link), false)
  place(link, 2100, -300)
  assert.equal(isVisible(link), false)
  place(link, 2100, 3000)
  assert.equal(isVisible(link), false)
  place(link, 2100)
  place(doc.querySelector('#window'), 3000, 10, 280, 80)
  assert.equal(isVisible(link), false)
  place(doc.querySelector('#window'), 10, 10, 280, 80)
  place(doc.querySelector('#item0').parentElement, 400)
  assert.equal(isVisible(link), false, '상자 안에 보이는 형제 칸이 없음')
  place(doc.querySelector('#item0').parentElement, 20)
  doc.querySelector('#item0').parentElement.hidden = true
  assert.equal(isVisible(link), false, '보이는 위치의 형제도 숨김 상태')
  doc.querySelector('#item0').parentElement.hidden = false
  doc.querySelector('#item3').parentElement.remove()
  doc.querySelector('#item1').parentElement.remove()
  assert.equal(isVisible(link), false, '같은 태그 형제 3개 미만')
  doc.querySelector('#window').style.overflowX = 'visible'
  doc.body.style.overflowX = 'hidden'
  doc.documentElement.style.overflowX = 'hidden'
  assert.equal(isVisible(link), false, 'body·html은 목록 상자가 아님')
})

test('T-40 1차: 문서 안 요소는 형제 칸의 크기를 계산하지 않는다', async t => {
  const doc = await carouselPage(t)
  doc.querySelector('#item1').parentElement.getClientRects = () => assert.fail('불필요한 형제 계산')
  assert.equal(isVisible(doc.querySelector('#item0')), true)
})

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
