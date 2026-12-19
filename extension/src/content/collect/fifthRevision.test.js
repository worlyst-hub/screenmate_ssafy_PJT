import test from 'node:test'
import assert from 'node:assert/strict'
import { loadFixture } from './fixture.js'
import { collectPage } from './index.js'
import { linkDestination, splitTopics } from './topic.js'
import { buildEasyView } from '../view/easyView.js'
import { actionIcon, shortcutElements } from './icons.js'
import { collectInfo } from './info.js'
import { pickSitePalette } from './color.js'

test('5차: 기존 상자 안 주제 분할과 도구 숨김, 외부 기사 모음 보존', async t => {
  const doc = await loadFixture(t, 'easy-topics')
  const { model, meta } = await collectPage({ doc })
  assert.deepEqual(meta.sections.map(section => [section.title, section.topic, section.actionIds.length]),
    [['금융', 'finance', 3], ['스포츠', 'sports', 3], ['카페', 'cafe', 1], ['기사 모음', '', 6], ['쇼핑', 'shopping', 1]])
  assert.equal(meta.hidden.controls, 3)
  assert.doesNotMatch(JSON.stringify([...model.actions, ...model.nav]), /증권 펼치기|홈 화면 설정|도움말보기/)
  const view = buildEasyView(model, meta)
  assert.match(view.home.hiddenNote, /화면 도구 3개/)
  assert.equal(view.home.cards.find(card => card.title === '그 밖의 바로 가기').count, 2)
  assert.ok(!view.home.cards.some(card => card.title === '카페'))
  doc.querySelector('#redirect').remove()
  const next = await collectPage({ doc })
  assert.ok(buildEasyView(next.model, next.meta).home.cards.some(card => card.title === '카페'))
  assert.ok(!JSON.stringify(model).includes('sports.example.com'))
})

test('5차: 주소 단어·국가 도메인·상대 주소·거쳐 가는 주소', async t => {
  const doc = await loadFixture(t, 'easy-topics', 'https://www.example.co.kr/guide')
  const el = doc.createElement('a')
  for (const [href, topic, domain] of [
    ['https://m.sports.example.co.kr/1', 'sports', 'example.co.kr'],
    ['https://www.example.com.cn/music/1', 'music', 'example.com.cn'],
    ['/news/1', 'news', 'example.co.kr'], ['/123', '', 'example.co.kr'],
    ['/index', '', 'example.co.kr'], ['/main', '', 'example.co.kr'],
    ['/service.do', '', 'example.co.kr'], ['/view.php', '', 'example.co.kr'],
    ['#news', '', ''], ['javascript:void(0)', '', ''],
  ]) {
    el.href = href
    assert.deepEqual([linkDestination(el).topic, linkDestination(el).domain], [topic, domain])
  }
  for (const key of ['url', 'u', 'target', 'redirect', 'returnUrl']) {
    el.href = `https://redirect.example.test/r?${key}=${encodeURIComponent('https://shopping.example.com/items')}`
    assert.equal(linkDestination(el).topic, 'shopping')
  }
  assert.equal(linkDestination(doc.createElement('button')).topic, '')
})

test('5차: 같은 제목의 이웃 상자를 넘어서 분할하지 않고 분할한 스포츠 카드는 합친다', async t => {
  const doc = await loadFixture(t, 'easy-topics')
  doc.body.innerHTML = `<main><section><h2>생활</h2>
    <a href="https://finance.example.com/1">금융 하나</a><a href="https://finance.example.com/2">금융 둘</a></section>
    <section><h2>생활</h2><a href="https://sports.example.com/1">경기 하나</a>
    <a href="https://sports.example.com/2">경기 둘</a></section></main>`
  const first = await collectPage({ doc })
  assert.deepEqual(first.meta.sections.map(section => section.title), ['생활'])
  doc.body.innerHTML = `<main>${[1, 2].map(i => `<section><h2>금융</h2>
    <a href="https://finance.example.com/${i}/1">금융 ${i} 하나</a>
    <a href="https://finance.example.com/${i}/2">금융 ${i} 둘</a>
    <a href="https://sports.example.com/${i}/1">경기 ${i} 하나</a>
    <a href="https://sports.example.com/${i}/2">경기 ${i} 둘</a></section>`).join('')}</main>`
  const second = await collectPage({ doc })
  const cards = buildEasyView(second.model, second.meta).home.cards
  assert.equal(cards.filter(card => card.title === '스포츠').length, 1)
  assert.equal(cards.find(card => card.title === '스포츠').count, 4)
})

test('5차: 모음 비율·외부 도메인 예외와 앞 묶음, 제목 우선순위', async t => {
  const doc = await loadFixture(t, 'easy-topics')
  const group = (hrefs, title = '금융') => ({ title, candidates: hrefs.map(href => {
    const el = doc.createElement('a'); el.href = href
    return { el, kind: 'link', label: '내용' }
  }) })
  const links = ['https://finance.example.com/1', 'https://finance.example.com/2',
    '#unknown', 'https://sports.example.com/1', 'https://sports.example.com/2']
  const split = splitTopics(group(links), () => '')
  assert.deepEqual(split.map(item => [item.title, item.candidates.length]), [['금융', 3], ['스포츠', 2]])
  assert.deepEqual(splitTopics(group(links), el => el.href.includes('sports') ? '오늘 경기' : '')
    .map(item => item.title), ['금융', '오늘 경기'])
  // 같은 사이트의 서로 다른 서비스(하위 도메인)는 1개짜리 묶음이 있어도 나눈다 (다음 '금융' 상자의 뉴스 홈·쇼핑·카페)
  assert.deepEqual(splitTopics(group([...links.filter(href => !href.startsWith('#')), 'https://cafe.example.com/1']), () => '')
    .map(item => [item.title, item.candidates.length]), [['금융', 2], ['스포츠', 2], ['카페', 1]])
  assert.deepEqual(splitTopics(group(['https://news.example.com/', 'https://shopping.example.com/',
    'https://cafe.example.com/']), () => '').map(item => item.title), ['뉴스', '쇼핑', '카페'])
  // 하위 도메인 안쪽 단어·사전 단어로 시작하는 단어 (top.cafe.example.com → 카페, shoppinghow → 쇼핑)
  assert.deepEqual(splitTopics(group(['https://news.example.com/', 'https://shoppinghow.other.test/',
    'https://top.cafe.example.com/']), () => '').map(item => item.title), ['뉴스', '쇼핑', '카페'])
  // 짧은 이름의 서비스 링크는 쇼핑만 다른 사이트(other.test)로 가도 나눈다
  assert.deepEqual(splitTopics(group(['https://news.example.com/', 'https://shopping.other.test/',
    'https://cafe.example.com/']), () => '').map(item => item.title), ['뉴스', '쇼핑', '카페'])
  assert.equal(splitTopics(group(['https://one.test/finance/1', 'https://one.test/finance/2',
    'https://two.test/sports/1', 'https://two.test/sports/2']), () => '').length, 1)
})

test('5차: 모든 도구 판단과 팝업·검색·계정 예외', async t => {
  const doc = await loadFixture(t, 'easy-topics')
  const names = ['펼치기', '접기', '열기', '더보기 닫기', '설정', '편집', '새로고침',
    '재생', '일시정지', '정지', '이전', '다음 페이지', '이전 목록', '다음 슬라이드',
    '도움말', '도움말보기', '글자 크기', '화면크기', '다크 모드', '언어 선택']
  doc.body.innerHTML = `<main><h1>도구 확인</h1>${names.map((name, index) => `<a href="#${index}">${name}</a>`).join('')}
    <a href="#a" aria-expanded="false">가</a><a href="#b" aria-haspopup="menu">나</a>
    <a href="#c" aria-pressed="false">다</a>
    ${['layer', 'toggle', 'setting', 'fold'].map(name => `<button class="${name}">도구 ${name}</button>`).join('')}
    <a href="/account" aria-expanded="false">로그인</a><button aria-pressed="false">회원가입</button>
    <form><input type="search" aria-label="찾을 말"><button type="submit" class="toggle">검색</button></form>
    <dialog open><button aria-expanded="false">도움말 열기</button></dialog>
    <a href="/guide">다음 신청 안내</a><a href="/unique">오늘의 루프</a></main>`
  const { model, meta } = await collectPage({ doc })
  assert.equal(meta.hidden.controls, names.length + 7)
  for (const name of ['로그인', '회원가입', '검색', '도움말 열기', '다음 신청 안내', '오늘의 루프']) {
    assert.ok([...model.actions, ...model.nav].some(action => action.label === name), name)
  }
  assert.equal(meta.dialog.actionIds.length, 1)
  assert.ok(model.inputs[0].submit_id)
})

test('4차 회귀: 같은 모양의 아이콘 줄과 오른쪽 장식 제외', async t => {
  const doc = await loadFixture(t, 'easy-topics')
  doc.body.innerHTML = `<header>${[1, 2, 3, 4].map(i => `<a class="service" href="/${i}"><img src="/icon.png">기능 ${i}</a>`).join('')}
    <a class="tool" href="/unique"><img src="/tool.png">별도 기능</a>
    <a class="arrow" href="/arrow">안내<img src="/arrow.png"></a></header>`
  doc.defaultView.Element.prototype.getBoundingClientRect = function () {
    const width = this.tagName === 'IMG' ? 32 : 200
    const left = this.matches('.arrow img') ? 150 : 0
    return { width, height: 32, left, top: 0, right: left + width, bottom: 32 }
  }
  const options = { isVisible: () => true }
  const candidates = [...doc.querySelectorAll('a')].map(el => ({ el, kind: 'link', label: el.textContent }))
  const icons = new Map(candidates.map(item => [item.el, actionIcon(item.el, options)]).filter(([, icon]) => icon))
  const shortcuts = shortcutElements(candidates, icons)
  assert.equal(shortcuts.size, 4)
  assert.ok(!shortcuts.has(doc.querySelector('.tool')))
  assert.ok(!icons.has(doc.querySelector('.arrow')))
})

test('4차 회귀: 정보 카드 제외 조건, 숨긴 제목, 화면 위치 순서', async t => {
  const doc = await loadFixture(t, 'easy-topics')
  doc.body.innerHTML = `<a href="/article"><div><h3>링크 속 상자</h3>12</div></a>
    <section><a href="/title"><h3>링크 속 제목</h3></a>34</section>
    <section><h3>가나다라마바사아자차카타파</h3>56</section>
    <section id="lower"><h3 hidden>날씨</h3><p>기온 7도</p></section>
    <section id="upper"><h3>증시</h3><p>지수 100</p></section>`
  doc.querySelector('#lower').getBoundingClientRect = () => ({ width: 200, height: 100, top: 300 })
  doc.querySelector('#upper').getBoundingClientRect = () => ({ width: 200, height: 100, top: 10 })
  const info = collectInfo(doc, { isVisible: el => !el.hidden }, [], [])
  assert.deepEqual(info.map(item => item.title), ['증시', '날씨'])
})

test('4차 회귀: 연한 배경 대신 글자색에서 강조색 선택', async t => {
  const doc = await loadFixture(t, 'easy-topics')
  doc.body.innerHTML = '<section style="background:#f8fafc"><a href="/guide" style="color:#256ef4">생활 안내</a></section>'
  const palette = pickSitePalette(doc)
  assert.equal(palette.accent, '#256ef4')
  assert.notEqual(palette.accent, '#f8fafc')
})
