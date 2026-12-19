import test from 'node:test'
import assert from 'node:assert/strict'
import { loadFixture } from './fixture.js'
import { collectPage } from './index.js'
import { contrastRatio, pickSitePalette } from './color.js'
import { buildEasyView, collectionSignature } from '../view/easyView.js'

async function fixture(t) {
  const doc = await loadFixture(t, 'easy-home')
  doc.defaultView.Element.prototype.getBoundingClientRect = function () {
    const style = doc.defaultView.getComputedStyle(this)
    const width = Number(this.getAttribute('width')) || parseFloat(style.width) || (this === doc.body ? 1280 : 300)
    const height = Number(this.getAttribute('height')) || parseFloat(style.height) || (this === doc.body ? 1800 : 100)
    return { width, height, left: 0, top: 0, right: width, bottom: height }
  }
  return doc
}

test('4차: 면적 기반 팔레트와 글자 대비, 투명색 합성 및 호스트 제외', async t => {
  const doc = await fixture(t)
  const palette = pickSitePalette(doc)
  assert.equal(palette.page, '#f2f4f7')
  assert.equal(palette.accent, '#fee500')
  assert.equal(palette.card, '#ffffff')
  for (const color of [palette.ink, palette.accent2]) {
    for (const background of [palette.page, palette.card]) assert.ok(contrastRatio(color, background) >= 4.5)
  }
  const overlay = doc.createElement('div')
  overlay.id = 'screenmate-root'
  overlay.style.cssText = 'width:3000px;height:3000px;background:red'
  doc.body.append(overlay)
  assert.deepEqual(pickSitePalette(doc), palette)
  doc.querySelector('.yellow').style.backgroundColor = 'rgba(254, 229, 0, 0.5)'
  assert.equal(pickSitePalette(doc).accent, '#fff280')
})

test('4차: 세 종류 아이콘과 머리말 바로 가기, 큰 그림 제외', async t => {
  const doc = await fixture(t)
  const { model, meta } = await collectPage({ doc })
  assert.equal(meta.shortcuts.length, 6)
  assert.equal(model.nav.length, 10)
  const icons = meta.shortcuts.map(id => meta.icons[id])
  assert.ok(icons.some(icon => icon.src.startsWith('data:image/svg+xml,')))
  assert.ok(icons.some(icon => icon.type === 'sprite' && icon.position === '-36px 0px'))
  assert.ok(icons.some(icon => icon.src === 'https://example.test/icon.png'))
  assert.equal(meta.icons[doc.querySelector('[href="/large"]').dataset.smId], undefined)
  assert.ok(meta.accounts.every(id => model.actions.some(action => action.id === id)))
})

test('4차: 정보 상자 중첩 제거·표·민감 칸 제외', async t => {
  const doc = await fixture(t)
  const data = await collectPage({ doc })
  assert.deepEqual(data.meta.info.map(info => info.title), ['날씨', '증시', '오늘 경기'])
  assert.deepEqual(data.meta.info[2].rows, [['가팀', '2 : 1', '나팀']])
  assert.doesNotMatch(JSON.stringify(data), /노출하면 안 되는 비밀번호|4111111111111111/)
  const view = buildEasyView(data.model, data.meta)
  assert.equal(view.home.info.length, 2)
})

test('4차: 이름이 같은 구역 통합·탭과 기사 연결·화면 번호 및 실제 target', async t => {
  const doc = await fixture(t)
  const { model, meta } = await collectPage({ doc })
  const original = JSON.stringify(model)
  const home = buildEasyView(model, meta)
  assert.deepEqual(home.numbers.map(item => item.no), home.numbers.map((_, index) => index + 1))
  assert.equal(home.home.cards.filter(card => card.title === '생활 안내').length, 1)
  const merged = home.home.cards.find(card => card.title === '생활 안내')
  assert.equal(buildEasyView(model, meta, { screen: { section: merged.key } }).detail.groups.length, 2)
  const news = home.home.cards.find(card => card.title === '오늘의 소식')
  const detail = buildEasyView(model, meta, { screen: { section: news.key } })
  assert.equal(detail.detail.tabs.length, 2)
  assert.equal(detail.detail.info.length, 1)
  assert.equal(detail.detail.groups.flatMap(group => group.actions).length, 6)
  assert.equal(detail.detail.hiddenCount, 2)
  assert.deepEqual(detail.numbers.map(item => item.no), detail.numbers.map((_, index) => index))
  for (const number of detail.numbers.filter(item => item.kind !== 'back')) {
    assert.ok(doc.querySelector(`[data-sm-id="${number.target}"]`))
  }
  assert.equal(buildEasyView(model, meta, { screen: { section: news.key }, expanded: { [news.key]: true } }).detail.hiddenCount, 0)
  assert.equal(JSON.stringify(model), original)
  assert.equal(buildEasyView(model, meta, { screen: { section: '사라진 구역' } }).screen, 'home')
})

test('4차: 동일 재수집 서명은 시각과 무관하고 탭 선택 변경은 반영한다', async t => {
  const doc = await fixture(t)
  const first = await collectPage({ doc })
  const second = await collectPage({ doc, now: () => new Date('2025-01-01') })
  assert.equal(collectionSignature(first.model, first.meta), collectionSignature(second.model, second.meta))
  doc.querySelector('[role="tab"]').setAttribute('aria-selected', 'false')
  const third = await collectPage({ doc })
  assert.notEqual(collectionSignature(first.model, first.meta), collectionSignature(third.model, third.meta))
})

test('4차: 80자를 넘는 기사 제목은 메타데이터로 전체를 전달한다', async t => {
  const doc = await fixture(t)
  const link = doc.querySelector('[href="/article/0"]')
  const title = '지역 주민에게 전하는 자세한 생활 안내와 오늘의 소식 '.repeat(8)
  link.textContent = title
  const { model, meta } = await collectPage({ doc })
  const home = buildEasyView(model, meta)
  const card = home.home.cards.find(item => item.title === '오늘의 소식')
  const detail = buildEasyView(model, meta, { screen: { section: card.key } })
  const article = detail.detail.groups.flatMap(group => group.actions).find(item => item.id === link.dataset.smId)
  assert.equal(article.label, title.trim())
  assert.ok(model.actions.find(item => item.id === link.dataset.smId).label.length <= 80)
})

test('4차: 연속된 같은 이름 구역도 원래 묶음의 구분선을 유지한다', async t => {
  const doc = await fixture(t)
  doc.querySelector('[href="/guide/2"]').parentElement.remove()
  const { model, meta } = await collectPage({ doc })
  const card = buildEasyView(model, meta).home.cards.find(item => item.title === '생활 안내')
  assert.equal(buildEasyView(model, meta, { screen: { section: card.key } }).detail.groups.length, 2)
})

test('4차: 허용하지 않는 아이콘 주소와 긴 SVG, 광고 아이콘은 수집하지 않는다', async t => {
  const doc = await fixture(t)
  doc.querySelector('img').src = 'javascript:alert(1)'
  doc.querySelector('svg').append(doc.createTextNode('가'.repeat(20001)))
  const ad = doc.createElement('div')
  ad.className = 'advertisement'
  ad.innerHTML = '<a href="/ad"><img width="36" height="36" src="https://example.test/ad.png">광고</a>'
  doc.body.append(ad)
  const { meta } = await collectPage({ doc })
  assert.ok(Object.values(meta.icons).every(icon => !icon.src.startsWith('javascript:')))
  assert.ok(Object.values(meta.icons).every(icon => !icon.src.includes('/ad.png')))
  assert.equal(meta.icons[doc.querySelector('svg').parentElement.dataset.smId], undefined)
})
