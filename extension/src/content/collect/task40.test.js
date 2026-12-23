import test from 'node:test'
import assert from 'node:assert/strict'
import { loadFixture } from './fixture.js'
import { collectPage } from './index.js'
import { isAdvertisement, isNoise } from './noise.js'
import { buildEasyView } from '../view/easyView.js'

const links = (count, prefix = '항목') => Array.from({ length: count }, (_, i) =>
  `<a href="/items/${prefix}/${i}">${prefix} ${i + 1}</a>`).join('')
const sectionFor = (doc, meta, selector) => meta.sections.find(section =>
  section.actionIds.includes(doc.querySelector(selector).dataset.smId))
const labelFor = (doc, model, selector) => model.actions.find(action =>
  action.id === doc.querySelector(selector).dataset.smId)?.label

test('T-40 1: 뒤쪽 생활 안내 22개와 통합 서비스까지 99개 안에서 빠짐없이 수집한다', async t => {
  const doc = await loadFixture(t, 'public-guide')
  doc.body.innerHTML = `<main><section><h2>자주 쓰는 기능</h2>${links(60)}</section>
    <section id="guide"><h2>생활 안내</h2>${links(22, '안내')}</section>
    <section id="services"><h2>통합 서비스</h2>${links(8, '통합')}</section></main>`
  const { model, meta } = await collectPage({ doc })
  assert.equal(model.actions.length, 90)
  assert.equal(sectionFor(doc, meta, '#guide a').actionIds.length, 22)
  assert.equal(sectionFor(doc, meta, '#services a').actionIds.length, 8)
  assert.deepEqual(model.actions.map(action => action.no), Array.from({ length: 90 }, (_, i) => i + 1))
})

test('T-40 2: 큰 일반 상자의 여러 제목을 무관한 링크에 붙이지 않는다', async t => {
  const doc = await loadFixture(t, 'public-guide')
  for (const tag of ['div', 'main', 'form']) {
    doc.body.innerHTML = `<${tag}><div><h2>첫 소식</h2>${links(22, '첫째')}</div>
      <div><h2>둘째 소식</h2>${links(22, '둘째')}</div>
      <a id="unrelated" href="/other">별도 안내</a></${tag}>`
    const { meta } = await collectPage({ doc })
    assert.equal(sectionFor(doc, meta, '#unrelated').title, '바로 가기', tag)
  }
})

test('T-40 2: 뒤에 나온 제목은 앞 링크에 붙이지 않고 제목 안 링크는 제목을 얻는다', async t => {
  const doc = await loadFixture(t, 'public-guide')
  doc.body.innerHTML = `<main><div><a id="before" href="/assistant">안내 도우미</a>
    <h2><a id="heading" href="/frequent">자주 쓰는 서비스</a></h2>
    <a id="after" href="/document">서류 조회</a></div></main>`
  const { meta } = await collectPage({ doc })
  assert.equal(sectionFor(doc, meta, '#before').title, '바로 가기')
  assert.equal(sectionFor(doc, meta, '#heading').title, '자주 쓰는 서비스')
  assert.equal(sectionFor(doc, meta, '#after').title, '자주 쓰는 서비스')
})

test('T-40 2: 제목 하나인 40개 초과 정상 구역은 이름을 유지한다', async t => {
  const doc = await loadFixture(t, 'public-guide')
  for (const tag of ['div', 'main', 'form', 'section']) {
    doc.body.innerHTML = `<${tag}><h2>주민 서비스</h2>${links(45)}</${tag}>`
    const { model, meta } = await collectPage({ doc })
    assert.equal(model.actions.length, 45, tag)
    assert.deepEqual(meta.sections.map(section => [section.title, section.actionIds.length]), [['주민 서비스', 45]], tag)
  }
})

test('T-40 2: 맨 위 이동은 본문과 메뉴에서 화면 도구로 숨긴다', async t => {
  const doc = await loadFixture(t, 'public-guide')
  doc.body.innerHTML = `<main><a href="#top">위로 이동</a><a href="#start">맨 위로</a><a href="#top2">TOP</a>
    <a href="/ranking">TOP 뉴스</a></main><nav><a href="#top3">top</a></nav>`
  const { model, meta } = await collectPage({ doc })
  assert.deepEqual(model.actions.map(action => action.label), ['TOP 뉴스'])
  assert.deepEqual(model.nav, [])
  assert.equal(meta.hidden.controls, 4)
})

test('T-40 3: 제목 없는 긴 목록은 가까운 바깥 제목을 얻고 서로 합쳐지지 않는다', async t => {
  const doc = await loadFixture(t, 'public-guide')
  doc.body.innerHTML = `<main>${['혜택 소식', '공지 안내'].map((title, i) => `<div>
    <a href="/heading/${i}"><h2>${title}</h2></a><div><ul>${Array.from({ length: 4 }, (_, j) =>
    `<li><a href="/items/${i}/${j}">${title}에서 전하는 주민 대상 새로운 안내 내용 ${j}</a></li>`).join('')}</ul></div></div>`).join('')}</main>`
  const { model, meta } = await collectPage({ doc })
  const lists = [...doc.querySelectorAll('ul')]
  for (const [i, title] of ['혜택 소식', '공지 안내'].entries()) {
    const ids = [...lists[i].querySelectorAll('a')].map(el => el.dataset.smId)
    const section = meta.sections.find(item => item.actionIds.includes(ids[0]))
    assert.equal(section.title, title)
    assert.ok(ids.every(id => section.actionIds.includes(id)))
    assert.ok(!section.actionIds.some(id => lists[1 - i].querySelector(`[data-sm-id="${id}"]`)))
  }
  assert.ok(!buildEasyView(model, meta).home.cards.some(card => card.title === '기사'))
})

test('T-40 3: 큰 틀과 뒤쪽 제목은 긴 목록에도 빌려 오지 않고 기사로 남긴다', async t => {
  const doc = await loadFixture(t, 'public-guide')
  const list = `<ul id="untitled">${links(4, '제목 없이 전하는 마을의 아주 자세하고 새로운 소식')}</ul>`
  for (const html of [
    `<div>${list}<h2>뒤쪽 서비스</h2>${links(2)}</div>`,
    `<div><h2>첫째 구역</h2>${links(22, '첫째')}<h2>둘째 구역</h2>${links(22, '둘째')}${list}</div>`,
  ]) {
    doc.body.innerHTML = html
    const { meta } = await collectPage({ doc })
    assert.equal(sectionFor(doc, meta, '#untitled a').title, '기사')
  }
})

test('T-40 4: 사용자 정의 태그의 광고 조각만 정확히 판정한다', async t => {
  const doc = await loadFixture(t, 'public-guide')
  for (const tag of ['x-ad-shopping', 'x-ads', 'x-advert-panel', 'x-advertisement']) {
    const el = doc.createElement(tag)
    assert.equal(isAdvertisement(el), true, tag)
    assert.equal(isNoise(el), true, tag)
  }
  for (const tag of ['x-address', 'x-header', 'x-add-item', 'header', 'address']) {
    const el = doc.createElement(tag)
    assert.equal(isAdvertisement(el), false, tag)
    assert.equal(isNoise(el), false, tag)
  }
})

test('T-40 4: 광고 하위 링크는 구역·위젯에 없고 보이는 바깥 광고만 센다', async t => {
  const doc = await loadFixture(t, 'public-guide')
  const rows = Array.from({ length: 3 }, (_, i) => `<li><a href="/items/${i}">제외 상품 이름 ${i}</a><span>12,000원 20%</span></li>`).join('')
  doc.body.innerHTML = `<main><section><h2>생활 소식</h2>${links(3, '소식')}
    <x-ad-shopping><ul>${rows}</ul><x-ads>${links(1, '제외')}</x-ads></x-ad-shopping></section>
    <x-advert><ul>${rows}</ul></x-advert><x-advertisement hidden>${links(1, '제외')}</x-advertisement>
    <x-address>${links(1, '주소')}</x-address></main>`
  const { model, meta } = await collectPage({ doc })
  assert.equal(meta.hidden.ads, 2)
  assert.doesNotMatch(JSON.stringify({ model, meta }), /제외/)
  assert.ok(model.actions.some(action => action.label === '주소 1'))
  assert.ok([...doc.querySelectorAll('x-ad-shopping a, x-advert a')].every(el => !el.hasAttribute('data-sm-id')))
})

test('T-40 5: 짧은 중복 링크에 자기 칸의 보이는 글자를 붙이고 가림·80자 제한을 지킨다', async t => {
  const doc = await loadFixture(t, 'public-guide')
  doc.body.innerHTML = `<main><ul>
    <li><span><a id="first" href="/live/1">LIVE</a></span><span>주민 대화</span><span hidden>제외 숨은 제목</span></li>
    <li><a id="second" href="/live/2">LIVE</a><strong>문화 이야기</strong><input value="제외 입력값"></li>
    <li><a id="private" href="/live/3">LIVE</a><span>연락처 010-1234-5678 person@example.com ${'긴 제목 '.repeat(30)}</span></li>
    </ul></main>`
  const { model, meta } = await collectPage({ doc })
  assert.equal(labelFor(doc, model, '#first'), 'LIVE · 주민 대화')
  assert.equal(labelFor(doc, model, '#second'), 'LIVE · 문화 이야기')
  const masked = labelFor(doc, model, '#private')
  assert.equal(masked.length, 80)
  assert.doesNotMatch(masked, /010|1234|5678|person|example/)
  assert.doesNotMatch(JSON.stringify(model), /제외/)
  for (const action of model.actions) assert.equal(meta.labels[action.id], action.label)
})

test('T-40 5: 다른 링크가 있는 칸·빈 칸·긴 이름·단독 이름은 보완하지 않는다', async t => {
  const doc = await loadFixture(t, 'public-guide')
  doc.body.innerHTML = `<main><ul><li><a id="mixed" href="/live/1">LIVE</a><a href="/other">다른 링크</a><span>빌리면 안 되는 제목</span></li>
    <li><a id="empty" href="/live/2">LIVE</a></li>
    <li><a id="unique" href="/only">단독</a><span>단독 설명</span></li>
    ${[1, 2].map(i => `<li><a id="long${i}" href="/long/${i}">여섯자가넘는이름</a><span>긴 이름의 설명</span></li>`).join('')}</ul></main>`
  const { model } = await collectPage({ doc })
  assert.equal(labelFor(doc, model, '#mixed'), 'LIVE')
  assert.equal(labelFor(doc, model, '#empty'), 'LIVE (2번째)')
  assert.equal(labelFor(doc, model, '#unique'), '단독')
  assert.equal(labelFor(doc, model, '#long1'), '여섯자가넘는이름')
  assert.equal(labelFor(doc, model, '#long2'), '여섯자가넘는이름 (2번째)')
})
