import test from 'node:test'
import assert from 'node:assert/strict'
import { loadFixture } from './fixture.js'
import { collectPage } from './index.js'

const readerText = text => `<strong style="position:absolute;width:0;height:0;text-indent:-9999px">${text}</strong>`

test('T-40 1차: LIVE 링크 안의 읽기 프로그램 제목을 칸 글자보다 먼저 쓰고 가린다', async t => {
  const doc = await loadFixture(t, 'public-guide')
  doc.body.innerHTML = `<main><ul>${['주민 대화', '문화 이야기', `010-1234-5678 person@example.com ${'긴 제목 '.repeat(30)}`]
    .map((title, i) => `<li><a href="/live/${i}">LIVE${readerText(title)}</a><span>바깥 설명</span></li>`).join('')}</ul></main>`
  for (const el of doc.querySelectorAll('strong')) {
    el.getClientRects = () => [{ left: 0, top: 0, width: 0, height: 0 }]
  }
  const { model, meta } = await collectPage({ doc })
  assert.equal(model.actions[0].label, 'LIVE · 주민 대화')
  assert.equal(model.actions[1].label, 'LIVE · 문화 이야기')
  assert.equal(model.actions[2].label.length, 80)
  assert.doesNotMatch(model.actions[2].label, /010|1234|5678|person|example/)
  for (const action of model.actions) assert.equal(meta.labels[action.id], action.label)
})

test('T-40 1차: 명시적으로 숨긴 링크 내부 글자와 입력값은 쓰지 않고 칸 글자로 보완한다', async t => {
  const doc = await loadFixture(t, 'public-guide')
  doc.body.innerHTML = `<main><ul>${['hidden', 'aria-hidden="true"', 'style="display:none"',
    'style="visibility:hidden"', 'style="visibility:collapse"', 'style="opacity:0"'].map((attr, i) =>
    `<li><a href="/live/${i}">LIVE<span ${attr}>${readerText('제외 제목')}</span>
    <input type="password" value="제외 비밀"><textarea>제외 입력</textarea></a><span>바깥 제목 ${i}</span></li>`).join('')}</ul></main>`
  for (const el of doc.querySelectorAll('strong')) el.getClientRects = () => []
  const { model } = await collectPage({ doc })
  assert.deepEqual(model.actions.map(action => action.label), Array.from({ length: 6 }, (_, i) => `LIVE · 바깥 제목 ${i}`))
  assert.doesNotMatch(JSON.stringify(model), /제외/)
})

const tabs = `<div><div role="tablist"><a role="tab" href="#digital">디지털</a>
  <button role="tab">생활 건강</button></div></div>`
const adProducts = '<x-ad-shopping><a href="/product/1">광고 상품</a></x-ad-shopping>'

test('T-40 1차: 가장 가까운 구역의 내용이 모두 광고면 제목·넘기기가 있어도 탭을 뺀다', async t => {
  const doc = await loadFixture(t, 'public-guide')
  for (const tag of ['section', 'div']) {
    doc.body.innerHTML = `<main><${tag}><h2><a href="/shopping">쇼핑</a></h2>${tabs}
      <a href="#prev">이전</a><a href="#next">다음</a><div>${adProducts}</div></${tag}>
      <section><h2>다른 구역</h2><a href="/news">일반 소식</a></section></main>`
    const { model, meta } = await collectPage({ doc })
    assert.ok(model.actions.some(action => action.label === '일반 소식'))
    assert.doesNotMatch(JSON.stringify({ model, meta }), /디지털|생활 건강|광고 상품/)
    assert.equal(meta.hidden.ads, 1)
    assert.ok([...doc.querySelectorAll('[role="tab"]')].every(el => !el.hasAttribute('data-sm-id')))
    assert.ok(meta.sections.every(section => section.tabIds.length === 0))
  }
})

test('T-40 1차: 광고 밖 내용이 하나라도 있거나 내용이 없는 탭 구역은 유지한다', async t => {
  const doc = await loadFixture(t, 'public-guide')
  for (const content of [adProducts + '<a href="/guide">일반 상품 안내</a>', '', '<a href="/guide">일반 안내</a>']) {
    doc.body.innerHTML = `<main><section><h2>분류 안내</h2>${tabs}${content}</section>
      <section>${adProducts}</section></main>`
    const { model } = await collectPage({ doc })
    assert.ok(model.actions.some(action => action.label === '디지털'))
    assert.ok(model.actions.some(action => action.label === '생활 건강'))
  }
})

test('T-40 1차: 다른 목록에 함께 있는 같은 기사는 양쪽 목록에 모두 남긴다', async t => {
  const doc = await loadFixture(t, 'public-guide')
  const list = (id, numbers) => `<section id="${id}"><h2>${id}</h2><ul>${numbers.map(n =>
    `<li><a href="/news/${n}">우리 마을 도서관 새 소식 ${n}번을 전합니다</a><span>마을신문</span></li>`).join('')}</ul></section>`
  doc.body.innerHTML = `<main>${list('소식', [1, 2, 3, 4])}${list('많이 본', [3, 5, 1])}</main>`
  const { meta } = await collectPage({ doc })
  assert.deepEqual(meta.widgets.map(widget => [widget.title, widget.items.length]), [['소식', 4], ['많이 본', 3]])
})

test('T-40 2차: 제목이 제목 태그가 아닌 링크여도 광고뿐인 구역의 탭을 뺀다', async t => {
  const doc = await loadFixture(t, 'public-guide')
  doc.body.innerHTML = `<main><div><h2>쇼핑</h2><div><div><strong><a href="/shopping">쇼핑</a></strong>${tabs}</div>
    <div>${adProducts}</div></div></div><section><h2>다른 구역</h2><a href="/news">일반 소식</a></section></main>`
  const { model } = await collectPage({ doc })
  assert.doesNotMatch(JSON.stringify(model), /디지털|생활 건강|광고 상품/)
  assert.ok(model.actions.some(action => action.label === '일반 소식'))
})

test('T-40 2차: 몇 칸에만 묶음 이름이 붙은 서비스 목록은 기사 목록 위젯이 아니다', async t => {
  const doc = await loadFixture(t, 'public-guide')
  const page = marked => `<main><section><h2>통합 서비스</h2><ul>${Array.from({ length: 12 }, (_, i) =>
    `<li>${i < marked ? `<span>묶음${i}번</span>` : '<span></span>'}<a href="/s/${i}">생활 지원 서비스 ${i}번</a></li>`).join('')}</ul></section></main>`
  doc.body.innerHTML = page(3)
  assert.equal((await collectPage({ doc })).meta.widgets.filter(widget => widget.kind === 'list').length, 0)
  doc.body.innerHTML = page(8)
  assert.equal((await collectPage({ doc })).meta.widgets.filter(widget => widget.kind === 'list').length, 1)
})
