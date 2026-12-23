import test from 'node:test'
import assert from 'node:assert/strict'
import { loadFixture } from './fixture.js'
import { collectPage } from './index.js'
import { maskText } from './mask.js'
import { isVisible } from './visible.js'
import * as sections from './sections.js'
import { actionSection, runCommand } from '../executor.js'
import { withActionMemory } from '../preload.js'
import { buildEasyView } from '../view/easyView.js'
import { buildWidgetView } from '../view/widgetView.js'

const { ownHeading, groupActions } = sections

async function documentFor(t, html) {
  const doc = await loadFixture(t, 'public')
  doc.body.innerHTML = html
  const rect = doc.defaultView.Element.prototype.getBoundingClientRect
  doc.defaultView.Element.prototype.getBoundingClientRect = function () {
    return this.hasAttribute('data-reader') ? { width: 0, height: 0, left: 0, top: 0, right: 0, bottom: 0 } : rect.call(this)
  }
  return doc
}
const links = (count, prefix = '항목') => Array.from({ length: count }, (_, i) =>
  `<a href="/${encodeURIComponent(prefix)}/${i}">${prefix} ${i}</a>`).join('')
const menu = (title = '민원서비스', content = links(2), attrs = '') =>
  `<li><button aria-expanded="false" ${attrs}>${title}</button><div style="display:none">${content}</div></li>`

test('T-43 1: 156개를 보존하며 200개 초과 시 첫 몫·번호·숨김 제외를 유지한다', async t => {
  const doc = await documentFor(t, `<main><section><h2>큰 구역</h2>${links(153)}</section>
    <section><h2>마지막 구역</h2>${links(3, '끝')}</section><div hidden>${links(20, '숨김')}</div></main>`)
  let page = await collectPage({ doc })
  assert.equal(page.model.actions.length, 156)
  doc.querySelector('section').insertAdjacentHTML('beforeend', links(100, '추가'))
  page = await collectPage({ doc })
  assert.equal(page.model.actions.length, 200)
  assert.deepEqual(page.model.actions.map(item => item.no), Array.from({ length: 200 }, (_, i) => i + 1))
  assert.equal(page.model.actions.filter(item => item.label.startsWith('끝')).length, 3)
  assert.ok(page.model.actions.every(item => !item.label.startsWith('숨김')))
})

test('T-43 2: 읽기용 제목을 구역·기억에 쓰고 보이는 제목을 먼저 쓴다', async t => {
  const doc = await documentFor(t, `<main><section id="sports"><h2 data-reader>스포츠</h2>
    <div role="tablist"><button role="tab">야구</button><button role="tab">축구</button></div>
    <ul><li><a href="/live">라이브 경기 안내</a></li></ul></section>
    <section id="prefer"><h2 data-reader>읽기용 이름</h2><h3>눈에 보이는 이름</h3>${links(2)}</section></main>`)
  const page = withActionMemory(await collectPage({ doc }), doc)
  const sports = doc.querySelector('#sports a')
  assert.equal(actionSection(sports), '스포츠')
  assert.equal(page.meta.actionMemory[sports.dataset.smId].section, '스포츠')
  assert.ok(page.meta.sections.filter(section => section.actionIds.includes(sports.dataset.smId)).every(section => section.title === '스포츠'))
  assert.equal(buildEasyView(page.model, page.meta).categories.filter(card => card.title === '스포츠').length, 1)
  assert.equal(ownHeading(doc.querySelector('#prefer'), { isVisible }).textContent, '눈에 보이는 이름')
  doc.querySelector('#sports h2').textContent = `010-1234-5678 ${'가'.repeat(100)}`
  const name = sections.headingText(doc.querySelector('#sports h2'), { isVisible })
  assert.equal(name.length, 80)
  assert.doesNotMatch(name, /010-1234-5678/)
})

test('T-43 2: 명시적으로 숨긴 제목·빈 제목·뒤쪽 제목과 큰 경계는 빌리지 않는다', async t => {
  const doc = await documentFor(t, '<main></main>')
  for (const attrs of ['hidden', 'aria-hidden="true"', 'style="display:none"', 'style="visibility:hidden"']) {
    doc.querySelector('main').innerHTML = `<section><div ${attrs}><h2 data-reader>금지 제목</h2></div>${links(1)}</section>`
    assert.equal(ownHeading(doc.querySelector('section'), { isVisible }), undefined, attrs)
    doc.querySelector('main').innerHTML = `<section><h2 data-reader ${attrs}>금지 제목</h2>${links(1)}</section>`
    assert.equal(ownHeading(doc.querySelector('section'), { isVisible }), undefined, attrs)
  }
  doc.querySelector('main').innerHTML = `<section><dialog><h2 data-reader>닫힌 대화</h2></dialog><h2 data-reader> </h2>${links(1)}</section>`
  assert.equal(ownHeading(doc.querySelector('section'), { isVisible }), undefined)
  doc.querySelector('main').innerHTML = `<div><h2 data-reader>첫 구역</h2><section>${links(45)}</section>
    <h3 data-reader>둘째 구역</h3>${links(2, '경계 밖')}</div><section>${links(1, '앞')}<h2 data-reader>나중 제목</h2></section>`
  const candidates = [...doc.querySelectorAll('a')].map(el => ({ el, kind: 'link', label: el.textContent }))
  const groups = groupActions(candidates, { isVisible })
  assert.ok(groups.filter(group => group.candidates.some(item => /경계 밖|^앞/.test(item.label))).every(group => group.title === '바로 가기'))
})

test('T-43 4: 숨은 메뉴는 클릭 없이 meta에만 수집하고 같은 카드·항목을 합친다', async t => {
  const doc = await documentFor(t, `<nav><ul>${menu('민원서비스')}${menu('민원서비스')}</ul></nav>
    <main><section><h2>민원서비스</h2>${links(2)}</section></main>`)
  let clicks = 0
  doc.querySelector('nav').addEventListener('click', () => clicks++)
  const page = withActionMemory(await collectPage({ doc }), doc)
  assert.equal(clicks, 0)
  assert.equal(page.meta.hidden.controls, 0)
  assert.ok(page.meta.menus.length)
  assert.ok(page.meta.menus.every(item => item.items.length === 2))
  assert.doesNotMatch(JSON.stringify(page.model), /https:\/\/fiction.test\/%/)
  const cards = buildEasyView(page.model, page.meta).categories.filter(card => card.title === '민원서비스')
  assert.equal(cards.length, 1)
  assert.equal(cards[0].groups.flatMap(group => group.actions).length, 2)
  // 같은 주소의 보이는 링크도 없어지면 숨은 링크의 기억한 주소로 이동한다.
  doc.querySelector('main').remove()
  const item = page.meta.menus[0].items[0]
  assert.ok(![...page.model.actions, ...page.model.nav].some(action => action.id === item.id))
  assert.ok([...page.model.actions, ...page.model.nav].every(action => !Object.hasOwn(action, 'href')))
  const destinations = []
  assert.equal((await runCommand({ action: 'OPEN', target: item.id }, {
    doc, actionMemory: page.meta.actionMemory, location: { assign: href => destinations.push(href) },
  })).ok, true)
  assert.deepEqual(destinations, [item.href])
})

test('T-43 4: 위험한 숨은 메뉴는 확인 전 이동하지 않는다', async t => {
  const doc = await documentFor(t, `<header><ul>${menu('업무', '<a href="/delete">자료 삭제</a><a href="/read">자료 조회</a>')}</ul></header>`)
  const page = withActionMemory(await collectPage({ doc }), doc)
  const item = page.meta.menus?.[0]?.items[0]
  assert.ok(item)
  const destinations = []
  const ctx = { doc, actionMemory: page.meta.actionMemory, location: { assign: href => destinations.push(href) } }
  const pending = await runCommand({ action: 'OPEN', target: item.id }, ctx)
  assert.equal(pending.needsConfirm, true)
  assert.deepEqual(destinations, [])
  assert.equal((await runCommand(pending.command, { ...ctx, confirmed: true, confirmGuard: pending.confirmGuard })).ok, true)
  assert.deepEqual(destinations, [item.href])
  const changed = await runCommand({ action: 'OPEN', target: item.id }, ctx)
  page.meta.actionMemory[item.id].href = 'https://fiction.test/other'
  assert.equal((await runCommand(changed.command, { ...ctx, confirmed: true, confirmGuard: changed.confirmGuard })).ok, false)
  assert.deepEqual(destinations, [item.href])
})

test('T-43 4: 같은 이름의 다른 주소를 누르지 않고 숨은 메뉴 주소로 이동한다', async t => {
  const doc = await documentFor(t, `<nav><ul>${menu('업무', '<a href="/wanted">이용 안내</a><a href="/second">서류 안내</a>')}</ul></nav>
    <main><section><h2>업무</h2><a href="/other">이용 안내</a></section></main>`)
  const page = withActionMemory(await collectPage({ doc }), doc)
  const destinations = []
  let wrongClicks = 0
  doc.querySelector('main a').addEventListener('click', event => {
    event.preventDefault()
    wrongClicks++
  })
  const item = page.meta.menus[0].items[0]
  const result = await runCommand({ action: 'OPEN', target: item.id }, {
    doc, actionMemory: page.meta.actionMemory, location: { assign: href => destinations.push(href) },
  })
  assert.equal(result.ok, true)
  assert.equal(wrongClicks, 0)
  assert.deepEqual(destinations, [item.href])
})

test('T-43 4: 화면 도구·광고·대화·가짜 주소 제외, 메뉴 10개와 항목 30개 한도', async t => {
  const doc = await documentFor(t, `<nav><ul>${['지원 목록 펼치기', '화면크기 제어', 'For Foreigners', '언어 선택'].map(title => menu(title)).join('')}
    ${menu('가짜 주소', '<a href="#x">첫째</a><a href="javascript:void(0)">둘째</a>')}
    ${menu('한 항목', links(1))}</ul></nav><dialog open><nav><ul>${menu('대화 메뉴')}</ul></nav></dialog>
    <daum-ad-shopping><nav><ul>${menu('광고 메뉴')}</ul></nav></daum-ad-shopping>
    <main><ul>${menu('본문 펼침')}</ul></main>`)
  assert.deepEqual((await collectPage({ doc })).meta.menus, [])
  doc.body.innerHTML = `<nav><ul>${Array.from({ length: 12 }, (_, i) => menu(`업무 ${i}`, links(35, `업무${i}`))).join('')}</ul></nav>`
  const page = await collectPage({ doc })
  assert.equal(page.meta.menus.length, 10)
  assert.ok(page.meta.menus.every(item => item.items.length === 30))
  assert.equal(page.meta.hidden.controls, 2)
})

test('T-43 4: aria-controls·같은 li의 상자를 찾고 민감 글자를 가린다', async t => {
  const doc = await documentFor(t, `<div role="navigation"><button aria-expanded="false" aria-controls="target">상담 업무</button>
    <ul><li><button aria-expanded="false">지역 업무</button><span>장식</span><div hidden>${links(2)}</div></li></ul></div>
    <div id="target" hidden><a href="/one">상담 010-1234-5678</a><a href="/two">조회</a></div>`)
  const { meta } = await collectPage({ doc })
  assert.equal(meta.menus.length, 2)
  assert.doesNotMatch(JSON.stringify(meta.menus), /010-1234-5678/)
})

test('T-43 4: 이미 펼쳐진 메뉴 항목은 사이트 메뉴 카드에 중복 표시하지 않는다', async t => {
  const doc = await documentFor(t, `<nav><ul>${menu()}</ul><a href="/home">사이트 홈</a></nav>`)
  doc.querySelector('button').setAttribute('aria-expanded', 'true')
  doc.querySelector('li > div').style.display = 'block'
  const { model, meta } = withActionMemory(await collectPage({ doc }), doc)
  const cards = buildEasyView(model, meta).categories
  const items = cards.flatMap(card => card.groups.flatMap(group => group.actions))
  for (const item of meta.menus[0].items) assert.equal(items.filter(action => action.id === item.id).length, 1)
  assert.ok(items.some(action => action.label === '사이트 홈'))
})

test('T-43 5: 페이지 글에서 머리말·메뉴·바닥글만 빼고 본문과 AI 근거를 남긴다', async t => {
  const text = '이 본문 문단은 화면에서 읽을 안내이므로 내용을 빠짐없이 보존합니다.'
  const doc = await documentFor(t, `<main><header><p>머리말에 있는 긴 안내 문구입니다. 페이지 글에서는 제외합니다.</p></header>
    <nav><p>민원서비스 혜택알리미 생활 안내 메뉴를 소개하는 문구입니다.</p></nav>
    <p>${text}</p><footer><p>콜센터 1588-2188, 02-721-0600 저작권 안내입니다.</p></footer></main>`)
  let page = await collectPage({ doc })
  let card = buildEasyView(page.model, page.meta).categories.find(card => card.title === '페이지 글')
  assert.deepEqual(card.blocks.map(block => block.fullText), [text])
  assert.ok(page.model.blocks.some(block => block.text?.includes('콜센터')))
  assert.ok(page.model.blocks.some(block => block.text === text))
  doc.querySelector('main > p').remove()
  page = await collectPage({ doc })
  assert.ok(!buildEasyView(page.model, page.meta).categories.some(card => card.title === '페이지 글'))
})

test('T-43 5: 의미 역할로 표시한 메뉴를 제외하고 main 밖 바닥글도 모델에 남긴다', async t => {
  const doc = await documentFor(t, `<main><div role="banner"><p>상단 안내입니다. 이 내용은 페이지 글에 넣지 않습니다.</p></div>
    <div role="navigation"><p>서비스 이름을 모아 둔 메뉴입니다. 페이지 글에 넣지 않습니다.</p></div>
    <p>짧은 본문</p><p>이것은 이용 절차를 자세히 소개하는 본문 문단으로 그대로 보존합니다.</p></main>
    <div role="contentinfo"><p>대표전화 02-123-4567로 문의해 주세요.</p></div>`)
  const { model, meta } = await collectPage({ doc })
  const blocks = buildEasyView(model, meta).categories.find(card => card.title === '페이지 글').blocks
  assert.equal(blocks.length, 2)
  assert.equal(blocks[0].fullText, '짧은 본문')
  assert.ok(model.blocks.some(block => block.text === '대표전화 02-123-4567로 문의해 주세요.'))
})

test('T-43 6: 대표 유선 번호만 보존하며 민감정보와 문맥 없는 번호는 가린다', () => {
  for (const word of ['콜센터', '고객센터', '대표번호', '대표전화', '민원안내', '상담전화']) {
    const text = `${word} 1588-2188, 02-721-0600, 031-123-4567`
    assert.equal(maskText(text), text)
    for (const secret of ['010-1234-5678', '+82 10-1234-5678', '070-1234-5678', '900101-1234567', '1234-5678-9012-3456', 'name@example.test']) {
      assert.ok(!maskText(`${word} ${secret}`).includes(secret), secret)
    }
  }
  for (const text of ['02-721-0600', '개인 연락처 031-123-4567', `콜센터 ${'가'.repeat(31)} 02-721-0600`, '02-721-0600 콜센터', '콜센터 039-123-4567']) {
    assert.ok(maskText(text).includes('*'), text)
  }
})

test('T-43 7: 정확한 넘기기 조작만 숨기고 실제 기사 링크를 보존한다', async t => {
  const names = ['새로운 뉴스', '새로운 뉴스 1 / 5', '새로운 기사 1 / 6', '새로운 포토', '새로운 연재', '새로운 그래픽', '다음 탭', '이전 탭', '이전페이지 보기']
  const keep = ['새로운 뉴스룸 소개', '다음 탭소닉 출시', '새로운 뉴스']
  const doc = await documentFor(t, `<main>${names.map(name => `<button>${name}</button>`).join('')}
    <a href="#">새로운 포토</a>${keep.map((name, i) => `<a href="/article/${i}">${name}</a>`).join('')}</main>`)
  const { model, meta } = await collectPage({ doc })
  assert.deepEqual(model.actions.map(item => item.label), keep)
  assert.equal(meta.hidden.controls, names.length + 1)
})

test('T-43 2: 이름 없는 큰 카드는 이름 있는 카드보다 먼저 그 밖으로 밀린다', () => {
  const actions = Array.from({ length: 45 }, (_, i) => ({ id: `a${i}`, kind: 'link', label: `기능 ${i}`, no: i + 1 }))
  const model = { title: '가상 안내', actions, nav: [], inputs: [], blocks: [] }
  const meta = { dialog: { blockIds: [], actionIds: [] }, hidden: {}, widgets: [
    { key: 'main', kind: 'list', role: 'headline', title: '주요 소식', items: actions.slice(0, 3).map(item => ({ id: item.id, title: item.label })) },
  ], sections: [
    { title: '바로 가기', actionIds: actions.slice(3, 15).map(item => item.id) },
    ...Array.from({ length: 10 }, (_, i) => ({ title: `이름 있는 구역 ${i}`, actionIds: actions.slice(15 + i * 3, 18 + i * 3).map(item => item.id) })),
  ] }
  const view = buildWidgetView(model, meta)
  assert.ok(!view.extraCategories.some(card => card.title === '바로 가기'))
  assert.ok(view.extraCategories.find(card => card.title === '그 밖의 것').groups.some(group => group.actions.some(item => item.id === 'a3')))
})

test('T-43 2: 여러 구역을 감싼 큰 section의 첫 제목을 다른 구역 카드 이름으로 쓰지 않는다', async t => {
  const board = (title, prefix) => `<div class="board"><h2 data-reader>${title}</h2>
    <div role="tablist"><a role="tab" href="#a">${prefix} 종합</a><a role="tab" href="#b">${prefix} 영상</a></div>
    <ul>${links(24, `${prefix}에서 전하는 오늘의 긴 소식 제목`)}</ul></div>`
  const doc = await documentFor(t, `<main><section>${board('첫 소식', '마을')}${board('운동 소식', '운동')}</section></main>`)
  const { model, meta } = await collectPage({ doc })
  assert.ok(meta.sections.some(section => section.title === '운동 소식'))
  const sport = buildEasyView(model, meta).categories.find(card => card.title === '운동 소식')
  assert.ok(sport.groups.flatMap(group => group.actions).some(action => action.label.startsWith('운동에서')))
  const first = buildEasyView(model, meta).categories.find(card => card.title === '첫 소식')
  assert.ok(!first.groups.flatMap(group => group.actions).some(action => action.label.startsWith('운동에서')))
})

test('T-43 2: 카드 안에서는 카드 이름과 겹치는 구역 이름을 떼고 모델의 이름은 그대로 둔다', async t => {
  const board = title => `<section><h2 data-reader>${title}</h2><a href="/${title}/1">종합</a><a href="/${title}/2">${title} 하나</a><a href="/${title}/3">${title} 둘</a></section>`
  const doc = await documentFor(t, `<main>${board('경제')}${board('문화')}</main>`)
  const { model, meta } = await collectPage({ doc })
  assert.ok(model.actions.some(action => action.label === '경제 · 종합'))
  const card = buildEasyView(model, meta).categories.find(item => item.title === '경제')
  assert.deepEqual(card.groups.flatMap(group => group.actions).map(action => action.label), ['종합', '경제 하나', '경제 둘'])
})
