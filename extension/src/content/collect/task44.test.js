import test from 'node:test'
import assert from 'node:assert/strict'
import { loadFixture } from './fixture.js'
import { collectPage } from './index.js'
import { itemType, isShareLabel } from './kinds.js'
import { isSearchPage, waitForResults } from './results.js'
import { withActionMemory } from '../preload.js'
import { buildWidgetView } from '../view/widgetView.js'
import { recommendationPayload } from '../recommend.js'

async function documentFor(t, html, path = '/search?q=x') {
  const doc = await loadFixture(t, 'public')
  doc.defaultView.history.replaceState(null, '', path)
  doc.body.innerHTML = html
  return doc
}
const header = (title, more = '다른 사이트 더보기') => `<div class="head"><div><h2>${title}</h2><button>안내</button></div>
  <div><a href="/more/${encodeURIComponent(title)}">${more}</a></div></div>`
const product = i => `<li><a class="thumb" href="https://shop.test/${i}"><img src="https://img.test/${i}.png" alt=""></a>
  <a href="https://shop.test/${i}"><strong>[가상서점]<b>노래</b>가 담긴 여행 책 ${i}권</strong> <em>13,${i}00</em>원 <span>배송비</span> 무료</a></li>`
const video = i => `<li><div><a class="thumb" href="https://video.test/watch/${i}"><img src="https://img.test/v${i}.png" alt=""><span>0${i}:15</span></a></div>
  <strong class="tit"><a href="https://video.test/watch/${i}">광장에서 부른 노래 영상 ${i}번째 이야기</a></strong>
  <a class="writer" href="https://video.test/channel/${i}"><strong>가상채널${i}</strong></a></li>`
const news = i => `<li><a class="writer" href="https://press.test/${i}">가상일보</a>
  <a class="tit_main" href="https://news.test/article/2026122${i}">${i}번째 가상 소식의 제목은 이렇게 길어요</a>
  <a class="desc" href="https://news.test/article/2026122${i}">본문 요약은 제목보다 훨씬 더 길게 이어지는 글이라서 제목으로 쓰면 안 됩니다 ${i}</a></li>`
const words = `<ul>${['노래 추천', '노래 가사', '노래 모음'].map(w => `<li><a href="/search?q=${encodeURIComponent(w)}">${w}</a></li>`).join('')}</ul>`
const list = (make, n = 4) => `<ul>${Array.from({ length: n }, (_, i) => make(i + 1)).join('')}</ul>`
const searchPage = `<main><div>${header('쇼핑 모음')}${list(product)}</div><div>${header('동영상')}${list(video)}</div>
  <div>${header('뉴스')}<a href="/search?sort=new">최신순</a>${list(news)}</div>
  <div><h2>관련 검색어</h2>${words}</div><div><h2>관련 검색어</h2>${words.replaceAll('?q=', '?from=b&q=')}</div></main>`
const view = page => buildWidgetView(page.model, page.meta, { expanded: { others: true } })
const items = card => card.groups.flatMap(group => group.actions)

test('T-44 1·3·4: 검색 화면은 원래 구역 이름·순서로 나누고 상품을 앞세우지 않는다', async t => {
  const doc = await documentFor(t, searchPage)
  const page = withActionMemory(await collectPage({ doc }), doc)
  const groups = page.meta.results.groups
  assert.deepEqual(groups.map(group => [group.title, group.type, group.items.length]),
    [['쇼핑 모음', 'product', 4], ['동영상', 'video', 4], ['뉴스', 'article', 4], ['관련 검색어', '', 3]])
  const result = view(page)
  assert.equal(result.main[0].title, '동영상')
  assert.deepEqual(result.extraCategories.slice(0, 3).map(card => card.title), ['쇼핑 모음', '뉴스', '관련 검색어'])
  assert.equal(result.extraCategories.filter(card => card.title === '관련 검색어').length, 1)
  const all = [...result.main[0].items, ...result.extraCategories.flatMap(items)]
  const addresses = all.map(item => page.meta.actionMemory[item.id]?.href).filter(Boolean)
  assert.equal(new Set(addresses).size, addresses.length)
  assert.ok(all.every(item => !/번째\)$/.test(item.title ?? item.label)))
})

test('T-44 2·4·5: 제목 링크를 고르고 종류·재생시간·가격을 따로 둔다', async t => {
  const doc = await documentFor(t, searchPage)
  const [shop, clips, articles] = (await collectPage({ doc })).meta.results.groups
  assert.equal(shop.items[0].title, '[가상서점]노래가 담긴 여행 책 1권')
  assert.equal(shop.items[0].price, '13,100')
  assert.deepEqual([clips.items[0].title, clips.items[0].duration], ['광장에서 부른 노래 영상 1번째 이야기', '01:15'])
  assert.equal(articles.items[0].title, '1번째 가상 소식의 제목은 이렇게 길어요')
  assert.ok(articles.items.every(item => item.type === 'article'))
})

test('T-44 2: 근거 없는 검색 결과를 기사라고 하지 않고, 상품뿐이면 상품을 보여 준다', async t => {
  const plain = i => `<li><a href="/service/${i}"><strong>가상 증명서 발급 신청 안내 ${i}</strong><p>신청하는 민원입니다</p></a></li>`
  let page = await collectPage({ doc: await documentFor(t, `<main>${list(plain)}</main>`) })
  assert.equal(view(page).main[0].title, '검색 결과')
  assert.ok(view(page).main[0].items.every(item => !item.type))
  page = await collectPage({ doc: await documentFor(t, `<main><div>${header('쇼핑 모음')}${list(product)}</div></main>`) })
  assert.equal(view(page).main[0].title, '쇼핑 모음')
})

test('T-44 1: 검색 화면이 아니어도 더보기가 붙은 제목을 쓰고 옆 구역 제목은 빌리지 않는다', async t => {
  let page = await collectPage({ doc: await documentFor(t, `<main><div>${header('추천 상품')}${list(product)}</div></main>`, '/') })
  assert.equal(page.meta.results, null)
  const widget = page.meta.widgets.find(item => item.kind === 'list')
  assert.deepEqual([widget.title, widget.role], ['추천 상품', 'product'])
  const side = `<div><h2>경기 결과</h2><a href="/game/1">가상팀이 다른 팀을 이긴 경기 보기 안내문</a></div>`
  page = await collectPage({ doc: await documentFor(t, `<main><div>${side}${list(news)}</div></main>`, '/') })
  assert.notEqual(page.meta.widgets.find(item => item.kind === 'list')?.title, '경기 결과')
})

test('T-44 2: 금액·시각만으로 상품·영상으로 보지 않는다', async t => {
  const doc = await documentFor(t, `<a id="a" href="/x">선수 310억 원 계약, 입장료 13,000원 인상</a>
    <li id="b"><a href="/game"><img src="https://img.test/t.png" alt=""><span>19:00</span> 경기전 가상팀 대 다른팀</a></li>
    <li id="c"><a href="/c">오전 09:30 회의 안내</a></li>`)
  const type = (selector, box) => itemType(doc.querySelector(selector), { box: doc.querySelector(box) }).type
  assert.equal(type('#a', '#a'), '')
  assert.equal(type('#b a', '#b'), '')
  assert.equal(type('#c a', '#c'), '')
})

test('T-44 2: 검색 화면 판정은 주소로만 하고 입력값을 읽지 않는다', async t => {
  const doc = await documentFor(t, '<input type="search">', '/list?query=abc')
  const input = { kind: 'search', get el() { throw new Error('입력칸을 읽음') } }
  assert.equal(isSearchPage(doc, [input]), true)
  assert.equal(isSearchPage(doc, []), false)
  doc.defaultView.history.replaceState(null, '', '/research/1?page=2')
  assert.equal(isSearchPage(doc, [input]), false)
})

test('T-44 7: 순위 변동 말은 통째로 떼고 검색어의 순위는 남긴다', async t => {
  const rows = ['가상대학교 순위 하락', '가상 인물 순위 변동없음', '새 소식 순위 신규진입', 'FIFA 순위', '이웃 나라 상승']
  const doc = await documentFor(t, `<main><aside><h2>실시간 트렌드</h2><ol>${rows.map((row, i) =>
    `<li><a href="/t/${i}">${i + 1} 위 ${row}</a></li>`).join('')}</ol></aside></main>`, '/')
  const rank = (await collectPage({ doc })).meta.widgets.find(item => item.kind === 'rank')
  assert.deepEqual(rank.rank.items.map(item => [item.text, item.trend]),
    [['가상대학교', 'down'], ['가상 인물', ''], ['새 소식', 'new'], ['FIFA 순위', ''], ['이웃 나라', 'up']])
})

test('T-44 7: 공유 버튼은 추천에 보내지 않고 이름이 비슷한 메뉴는 남긴다', async t => {
  for (const label of ['페이스북', 'X', '링크복사', '카카오톡 공유하기', '생활가이드 · 페이스북']) assert.equal(isShareLabel(label), true, label)
  for (const label of ['페이스북 광고 안내', '공유 자전거', 'X선 검사']) assert.equal(isShareLabel(label), false, label)
  const doc = await documentFor(t, '<main><button>페이스북</button><button>링크복사</button><button>민원 신청</button></main>', '/')
  const page = await collectPage({ doc })
  assert.deepEqual(recommendationPayload(page.model, doc, doc.location, page.meta).actions.map(item => item.label), ['민원 신청'])
  assert.equal(page.model.actions.length, 3)
})

test('T-44 4: 검색 결과는 늦게 뜨는 구역을 잠깐 기다리고, 다른 화면은 기다리지 않는다', async t => {
  const doc = await documentFor(t, '<main><a href="/1">첫 결과</a></main>')
  let calls = 0
  const sleep = async () => { calls += 1; if (calls === 2) doc.body.insertAdjacentHTML('beforeend', '<a href="/2">늦은 결과</a>') }
  await waitForResults(doc, { sleep })
  assert.equal(doc.querySelectorAll('a').length, 2)
  assert.ok(calls >= 5 && calls <= 17)
  calls = 0
  doc.defaultView.history.replaceState(null, '', '/')
  await waitForResults(doc, { sleep })
  assert.equal(calls, 0)
})

test('T-44 5: 화면과 읽어 주는 이름에 종류·재생 시간·가격을 붙인다', async () => {
  const { spokenLabel, typeMark } = await import('../view/easyView.js')
  assert.equal(typeMark({ type: 'video' }), '[영상]')
  assert.equal(typeMark({ type: '' }), '')
  assert.equal(spokenLabel({ type: 'video', duration: '01:15' }, '제목'), '영상, 제목, 재생 시간 01:15')
  assert.equal(spokenLabel({ type: 'product', price: '13,100' }, '책'), '쇼핑, 책, 13,100원')
  assert.equal(spokenLabel({}, '일반 단추'), '일반 단추')
})

test('T-44 4: 뒤에 열어 둔 탭은 보일 때까지 기다렸다가 읽는다', async t => {
  const doc = await documentFor(t, '<main><a href="/1">첫 결과</a></main>')
  let state = 'hidden'
  Object.defineProperty(doc, 'visibilityState', { get: () => state })
  let calls = 0
  await waitForResults(doc, { sleep: async () => { calls += 1; if (calls === 40) state = 'visible' } })
  assert.ok(calls > 40)
  calls = 0
  state = 'hidden'
  await waitForResults(doc, { active: () => calls < 3, sleep: async () => { calls += 1 } })
  assert.equal(calls, 3)
})

test('T-44 3: 이름 없는 묶음보다 제목 있는 구역을 먼저 보여 준다', async t => {
  const doc = await documentFor(t, `<main><div>${list(i => `<li><a href="/n/${i}">가상 인물의 긴 소개 문장 ${i}번째 줄</a></li>`)}</div><div>${header('뉴스')}${list(news)}</div></main>`)
  assert.equal(view(await collectPage({ doc })).main[0].title, '뉴스')
})

test('첫 검색 결과가 600ms 뒤에 나타나도 빈 화면을 확정하지 않는다', async t => {
  const doc = await documentFor(t, '<header><a href="/">홈</a></header><main></main>')
  let calls = 0
  await waitForResults(doc, { sleep: async () => {
    if (++calls === 6) doc.querySelector('main').innerHTML = '<a href="/late">늦게 도착한 결과</a>'
  } })
  assert.ok(calls >= 10 && calls <= 17)
})

test('같은 영역에 검색 구역이 네 개 이상이어도 각 제목을 유지한다', async t => {
  const titles = ['뉴스', '동영상', '쇼핑', '블로그']
  const doc = await documentFor(t, '<main>' + titles.map((title, i) =>
    `<h2>${title}</h2><ul><li><a href="/r/${i}">검색 결과 문서 ${i}</a></li></ul>`).join('') + '</main>')
  const page = await collectPage({ doc })
  assert.deepEqual(page.meta.results.groups.map(group => group.title), titles)
})

test('검색 결과가 끝까지 비어 있으면 제한 시간에 대기를 끝낸다', async t => {
  const doc = await documentFor(t, '<main></main>')
  let elapsed = 0
  await waitForResults(doc, { limit: 1200, sleep: async ms => { elapsed += ms } })
  assert.equal(elapsed, 1200)
})
