import test from 'node:test'
import assert from 'node:assert/strict'
import { JSDOM } from 'jsdom'
import { isNoise } from './noise.js'
import { linkWidgets } from './widgets.js'
import { loadFixture } from './fixture.js'
import { collectPage } from './index.js'
import { readIcon, actionIcon, shortcutElements } from './icons.js'
import { getLabel } from './label.js'
import { sectionRole } from './roles.js'
import { validatePageModel } from '../../shared/schema.js'

async function fixture(t, name) {
  const doc = await loadFixture(t, name)
  doc.defaultView.Element.prototype.getBoundingClientRect = function () {
    const style = doc.defaultView.getComputedStyle(this)
    const width = Number(this.getAttribute('width')) || parseFloat(style.width) || 300
    const height = Number(this.getAttribute('height')) || parseFloat(style.height) || 100
    return { width, height, left: 0, top: 0, right: width, bottom: height }
  }
  return doc
}

const actionIn = (doc, model, selector) => {
  const ids = new Set([...doc.querySelectorAll(selector)].map(el => el.dataset.smId))
  return model.actions.filter(action => ids.has(action.id))
}
const roleIn = (doc, meta, selector, role) => {
  const ids = new Set([...doc.querySelectorAll(selector)].map(el => el.dataset.smId))
  assert.ok(meta.sections.some(section => section.role === role && section.actionIds.some(id => ids.has(id))), `${selector}: ${role}`)
}

test('T-25: 머리말 가상 아이콘 10개, 뒤쪽 구역과 개수 제한 전 역할을 보존한다', async t => {
  const doc = await fixture(t, 'portal-header-shortcuts')
  doc.querySelector('#headlines ul').insertAdjacentHTML('beforeend', Array.from({ length: 180 }, (_, i) =>
    `<li><a href="/stories/extra-${i}">우리 마을의 추가 소식 ${i}번을 자세히 전합니다</a></li>`).join(''))
  const { model, meta } = await collectPage({ doc })
  assert.equal(model.actions.length, 200)
  assert.deepEqual(validatePageModel(model), { ok: true, errors: [] })
  assert.deepEqual(meta.shortcuts.map(id => model.actions.find(item => item.id === id).label),
    Array.from({ length: 10 }, (_, i) => `기능${i + 1}`))
  assert.ok(meta.shortcuts.every(id => model.actions.findIndex(item => item.id === id) < 13))
  assert.equal(meta.icons[meta.shortcuts[0]].position, '-44px -88px')
  assert.equal(meta.icons[meta.shortcuts[0]].width, 40)
  assert.equal(meta.icons[meta.shortcuts[0]].height, 42)
  assert.ok(model.nav.some(item => item.label === '전체 메뉴'))
  for (const area of ['weather', 'stock', 'products', 'videos']) {
    assert.ok(actionIn(doc, model, `#${area} a`).length, area)
  }
  for (const [area, role] of [['shortcuts', 'shortcut'], ['headlines', 'headline'], ['directory', 'directory'],
    ['feed', 'feed'], ['weather', 'info'], ['stock', 'info'], ['products', 'product'], ['account', 'account']]) {
    roleIn(doc, meta, `#${area} a`, role)
  }
  assert.ok(meta.widgets.every(item => typeof item.role === 'string'))
  assert.ok(!meta.widgets.some(item => item.kind === 'rank'))
  assert.equal(meta.widgets.find(item => item.kind === 'weather').weather.temp, '5.2°')
  assert.ok(meta.widgets.some(item => item.kind === 'stock'))
  const videoId = doc.querySelector('#videos a').dataset.smId
  const videos = meta.widgets.find(item => item.items?.some(row => row.id === videoId))
  assert.equal(videos.title, '동영상')
  assert.notEqual(videos.title, '로그인 정보')
  const second = await collectPage({ doc })
  assert.deepEqual(second.model.actions, model.actions)
  assert.deepEqual(second.meta, meta)
})

test('T-25: 중복 이름에는 실제 구역 제목을 붙이고 늦게 나온 바로가기는 앞에 둔다', async t => {
  const doc = await fixture(t, 'portal-duplicates')
  doc.querySelector('#today').insertAdjacentHTML('beforebegin', `<section><h2>추가 소식</h2><ul>${Array.from({ length: 180 }, (_, i) =>
    `<li><a href="/stories/extra-${i}">오늘 전하는 마을의 추가 소식 ${i}번입니다</a></li>`).join('')}</ul></section>`)
  const { model, meta } = await collectPage({ doc })
  assert.equal(model.actions.length, 200)
  assert.equal(meta.shortcuts.length, 7)
  assert.deepEqual(model.actions.slice(1, 8).map(item => item.id), meta.shortcuts)
  for (const name of ['스포츠', '카페']) {
    assert.ok(model.actions.some(item => item.label === `오늘의 소식 · ${name}`))
    assert.ok(model.actions.some(item => item.label === `모임 안내 · ${name}`))
  }
  for (const name of ['지역 방송', '문화 방송', '생활 방송']) {
    assert.ok(model.actions.some(item => item.label === `${name} · LIVE`))
  }
  assert.equal(meta.labels[doc.querySelector('#community a').dataset.smId], '모임 안내 · 스포츠')
  assert.ok(model.actions.every(item => !/\(\d+번째\)/.test(item.label)))
  assert.ok(actionIn(doc, model, '#weather a').length)
  const weather = meta.widgets.find(item => item.kind === 'weather')
  assert.equal(weather.weather.high, '4 ˚C')
  assert.equal(weather.weather.low, '-4 ˚C')
  assert.equal(weather.weather.temp, '4.8 °C')
  roleIn(doc, meta, '#products a', 'product')
})

test('T-25: 긴 상황 링크 뒤의 서비스·공지와 이름 있는 계정을 남긴다', async t => {
  const doc = await fixture(t, 'public-guide')
  doc.querySelector('#guide ul').insertAdjacentHTML('beforeend', Array.from({ length: 180 }, (_, i) =>
    `<li><a href="/guides/extra-${i}">추가 가족 서류 ${i}번을 준비할 때</a></li>`).join(''))
  const { model, meta } = await collectPage({ doc })
  assert.equal(model.actions.length, 200)
  assert.equal(actionIn(doc, model, '#onestop a').length, 6)
  assert.equal(actionIn(doc, model, '#notices a').length, 5)
  roleIn(doc, meta, '#guide a', 'guide')
  roleIn(doc, meta, '#notices a', 'headline')
  assert.deepEqual(meta.accounts.map(id => model.actions.find(item => item.id === id)?.label), ['로그인', '회원가입'])
  assert.ok(meta.accounts.every(id => !id.startsWith('n')))
  const tab = model.actions.find(item => item.id === meta.selectedTabs[0])
  assert.equal(tab.label, '가족교육')
  assert.ok(!model.nav.some(item => /로그인|회원가입/.test(item.label)))
  assert.deepEqual(model.actions.map(item => item.no), Array.from({ length: 200 }, (_, i) => i + 1))
})

test('T-25: 가상 요소의 생성 여부·주소·크기와 기사 혼합 줄을 검사한다', async t => {
  const doc = await fixture(t, 'portal-header-shortcuts')
  const options = { isVisible: () => true }
  const node = doc.querySelector('.service-icon')
  const computed = doc.defaultView.getComputedStyle
  let pseudo = { content: '""', backgroundImage: 'url("/after.png")', width: '32px', height: '36px', backgroundPosition: '-2px -3px', backgroundSize: '100px 100px' }
  doc.defaultView.getComputedStyle = (el, kind) => kind
    ? kind === '::after' ? pseudo : { content: 'none' } : computed(el)
  assert.equal(readIcon(node, options).src, 'https://fiction.test/after.png')
  for (const change of [{ content: 'none' }, { content: 'normal' }, { width: '65px' },
    { backgroundImage: 'url("javascript:alert(1)")' }, { display: 'none' }]) {
    const original = pseudo
    pseudo = { ...pseudo, ...change }
    assert.equal(readIcon(node, options), null)
    pseudo = original
  }
  doc.defaultView.getComputedStyle = computed
  const box = doc.querySelector('#shortcuts')
  const shortcutsIn = () => {
    const candidates = [...box.querySelectorAll('a')].map(el => ({ el, label: getLabel(el, options), kind: 'link' }))
    const icons = new Map(candidates.map(item => [item.el, actionIcon(item.el, options)]).filter(([, icon]) => icon))
    return shortcutElements(candidates, icons, options).size
  }
  // 줄 끝에 맞지 않는 링크가 한두 개(펼침 버튼·광고)면 바로가기 줄로 본다.
  box.insertAdjacentHTML('beforeend', '<li><a class="story" href="/stories/mixed-1">마을의 새로운 소식을 아주 자세히 전하는 긴 기사 제목</a></li>')
  assert.equal(shortcutsIn(), 10)
  // 기사 제목이 여러 개 섞이면 언론사 묶음이므로 바로가기 줄이 아니다.
  box.insertAdjacentHTML('beforeend', '<li><a class="story" href="/stories/mixed-2">이웃 동네 도서관이 새로 문을 연다는 긴 기사 제목</a></li>'
    + '<li><a class="story" href="/stories/mixed-3">주말 장터에 사람이 많이 몰렸다는 아주 긴 기사 제목</a></li>')
  assert.equal(shortcutsIn(), 0)
})

test('T-25: 온도 세 표기와 최고·최저 순서, 온도 행의 순위 오인식을 막는다', async t => {
  const doc = await fixture(t, 'portal-duplicates')
  for (const [text, high, low] of [['최저 -3° 최고 6°', '6°', '-3°'], ['-3° 6°', '6°', '-3°'],
    ['4 ℃ / -4 ℃', '4 ℃', '-4 ℃']]) {
    doc.body.innerHTML = `<main><section><h2>날씨</h2><p>${text}</p><a href="/forecast">날씨 자세히</a></section>
      <section><ul><li>19 흐림 0°</li><li>20 구름 1℃</li><li>18 맑음 2 ˚C</li></ul></section></main>`
    const { meta } = await collectPage({ doc })
    const weather = meta.widgets.find(item => item.kind === 'weather').weather
    assert.equal(weather.high, high)
    assert.equal(weather.low, low)
    assert.ok(!meta.widgets.some(item => item.kind === 'rank'))
  }
})

test('T-25: 상태 꼬리만 제거하고 애매한 구역과 항목 밖 상품 단서는 추측하지 않는다', async t => {
  const doc = await fixture(t, 'public-guide')
  const button = doc.createElement('button')
  for (const suffix of [' 선택됨', ' selected', ' 현재 선택']) {
    button.textContent = `가족교육${suffix}`
    assert.equal(getLabel(button, { isVisible: () => true }), '가족교육')
  }
  button.textContent = '선택 안내'
  assert.equal(getLabel(button, { isVisible: () => true }), '선택 안내')
  doc.body.innerHTML = '<section><h2>안내</h2><p>1,000원 20%</p><a href="/one">물건</a><a href="/two">자료</a></section>'
  const box = doc.querySelector('section')
  const candidates = [...box.querySelectorAll('a')].map(el => ({ el, kind: 'link', label: el.textContent }))
  assert.equal(sectionRole({ box, candidates }, { isVisible: () => true }), 'other')
})

test('T-25: 구역별 첫 몫 뒤에는 원래 순서로 채우고 우선 항목도 200개를 넘지 않는다', async t => {
  const doc = await fixture(t, 'public-guide')
  const buttons = (count, prefix) => Array.from({ length: count }, (_, i) => `<button>${prefix}${i + 1}</button>`).join('')
  doc.body.innerHTML = `<main><section id="large"><h2>큰 구역</h2>${buttons(240, '기능')}</section>
    <section id="small"><h2>작은 구역</h2>${buttons(3, '도움')}</section></main>`
  let data = await collectPage({ doc })
  assert.equal(data.model.actions.length, 200)
  assert.equal(actionIn(doc, data.model, '#small button').length, 3)
  assert.deepEqual(actionIn(doc, data.model, '#large button').map(item => item.label),
    Array.from({ length: 197 }, (_, i) => `기능${i + 1}`))
  doc.body.insertAdjacentHTML('beforeend', `<dialog open>${buttons(220, '확인')}</dialog>`)
  data = await collectPage({ doc })
  assert.equal(data.model.actions.length, 200)
  assert.equal(data.meta.dialog.actionIds.length, 200)
  assert.deepEqual(data.model.actions.map(item => item.label), Array.from({ length: 200 }, (_, i) => `확인${i + 1}`))
})

test('T-25: 정상 순위 위젯과 그 구역은 정보 역할로 남는다', async t => {
  const doc = await fixture(t, 'public-guide')
  doc.body.innerHTML = '<main><section><h2>실시간</h2><ul><li>1 <a href="/first">주민 행사</a></li><li>2 <a href="/second">문화 교실</a></li></ul></section></main>'
  const { meta } = await collectPage({ doc })
  assert.equal(meta.widgets.find(item => item.kind === 'rank').role, 'info')
  roleIn(doc, meta, 'li a', 'info')
})

test('T-25: type_ad 같은 수식어만 붙은 링크 많은 묶음은 광고로 버리지 않는다', () => {
  const dom = new JSDOM(`<div id="row" class="shortcut_area type_ad">${
    ['메일', '카페', '블로그', '쇼핑', '뉴스', '지도'].map(name => `<a href="/${name}">${name}</a>`).join('')
  }</div><div id="slot" class="slot type_ad"><a href="/promo">홍보</a></div><div id="banner" class="ad_banner">${
    ['하나', '둘', '셋', '넷', '다섯'].map(name => `<a href="/${name}">${name}</a>`).join('')}</div>`)
  const doc = dom.window.document
  assert.equal(isNoise(doc.getElementById('row')), false)
  assert.equal(isNoise(doc.getElementById('slot')), true)
  assert.equal(isNoise(doc.getElementById('banner')), true)
  dom.window.close()
})

test('T-25: 링크 이름에 든 날씨·증시 값으로 위젯을 만든다', () => {
  const widgets = linkWidgets([
    { id: 'a1', label: '5.2° 맑음 최저기온 -3° 최고기온 6°' },
    { id: 'a2', label: '17시 구름많음 4° 19 흐림 0° 21 흐림 -0.9° 23 맑음 -2°' },
    { id: 'a3', label: '코스피 5,290.34 상승 139.86 +2.72%' },
    { id: 'a4', label: '가상전자 하락 1.20% 85,500' },
  ])
  const weather = widgets.find(item => item.kind === 'weather')
  assert.deepEqual(weather.weather, { temp: '5.2°', state: '맑음', high: '6°', low: '-3°', extra: '' })
  assert.equal(weather.key, 'a1')
  const stock = widgets.find(item => item.kind === 'stock')
  assert.deepEqual(stock.stock, [
    { name: '코스피', value: '5,290.34', change: '2.72%', dir: 'up' },
    { name: '가상전자', value: '85,500', change: '1.20%', dir: 'down' },
  ])
  assert.ok(widgets.every(item => item.role === 'info'))
})

test('T-25: 계정 묶음에는 감싼 큰 상자의 다른 구역 제목을 붙이지 않는다', async t => {
  const doc = await fixture(t, 'public-guide')
  const { model, meta } = await collectPage({ doc })
  const account = meta.sections.find(section => section.role === 'account')
  assert.equal(account.title, '내 계정')
  assert.ok(model.actions.filter(item => /로그인|회원가입/.test(item.label))
    .every(item => !item.label.includes(' · ')))
})
