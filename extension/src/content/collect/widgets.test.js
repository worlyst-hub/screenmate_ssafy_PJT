import test from 'node:test'
import assert from 'node:assert/strict'
import { collectPage } from './index.js'
import { loadFixture } from './fixture.js'
import { linkWidgets } from './widgets.js'
import { buildWidgetView } from '../view/widgetView.js'
import { preloadTabs, cacheSelectedTabs } from '../preload.js'

for (const groupCount of [2, 3]) {
  test(`T-35 ul ${groupCount}개 × li 4개의 모든 기사에 자기 사진을 연결한다`, async t => {
    const doc = await loadFixture(t, 'easy-widgets-ranked')
    const articles = Array.from({ length: groupCount * 4 }, (_, i) => ({
      title: `마을 소식 ${i + 1} ${'자세한 안내 '.repeat(i % 4 + 1)}`.trim(),
      image: `https://images.example.test/photo-${i + 1}.jpg`,
      href: `/news/${i + 1}`,
    }))
    doc.body.innerHTML = `<main><section><h2>많이 본 기사</h2><div>${Array.from({ length: groupCount }, (_, group) =>
      `<ul>${articles.slice(group * 4, group * 4 + 4).map(item => `<li>
        <a href="${item.href}"><img src="${item.image}" alt="${item.title}"></a>
        <a href="${item.href}">${item.title}</a></li>`).join('')}</ul>`).join('')}</div></section></main>`
    const { meta } = await collectPage({ doc })
    const items = meta.widgets.filter(widget => widget.kind === 'list').flatMap(widget => widget.items)
    assert.deepEqual(items.map(({ title, image }) => ({ title, image })),
      articles.map(({ title, image }) => ({ title, image })))
    assert.equal(new Set(items.map(item => item.id)).size, articles.length)
  })
}

async function rankedFixture(t) {
  const doc = await loadFixture(t, 'easy-widgets-ranked')
  const tabs = [...doc.querySelectorAll('.news-board [role="tab"]')]
  const clicks = []
  doc.querySelectorAll('img').forEach(img => {
    img.getBoundingClientRect = () => ({ width: img.width, height: img.height, left: 0, top: 0 })
  })
  tabs.forEach(tab => tab.addEventListener('click', event => {
    event.preventDefault()
    clicks.push(tab)
    tabs.forEach(button => {
      button.setAttribute('aria-selected', String(button === tab))
      doc.getElementById(button.getAttribute('aria-controls')).hidden = button !== tab
    })
  }))
  let time = 0
  return { doc, tabs, clicks, now: () => time, sleep: async ms => { time += ms } }
}

test('T-32 미리 읽기 없이도 이전 headline 묶음의 제목과 다섯 탭을 유지한다', async t => {
  const { doc, tabs } = await rankedFixture(t)
  const first = await collectPage({ doc })
  const before = buildWidgetView(first.model, first.meta).main[0]
  let previous = first.meta
  for (const tab of [tabs.at(-1), ...tabs.slice(0, -1)]) {
    tab.click()
    const page = cacheSelectedTabs(await collectPage({ doc }), previous, doc)
    previous = page.meta
    const main = buildWidgetView(page.model, page.meta).main[0]
    assert.equal(main.title, '오늘의 소식')
    assert.deepEqual(main.tabIds, before.tabIds)
    assert.deepEqual(main.tabs.map(item => item.label), ['뉴스', '스포츠', '연예', '경제', '많이 본'])
    assert.equal(main.tabs.find(item => item.selected).id, tab.dataset.smId)
    if (tab !== tabs.at(-1)) assert.equal(main.items.filter(item => item.image).length, 2)
    else {
      assert.equal(main.items.length, 8)
      assert.equal(main.role, 'feed', '수집기의 피드 판별은 유지한다')
      assert.ok(main.items.every(item => item.image && !item.source))
      assert.equal(main.items[0].title, '주민들이 함께 만든 마을 정원이 문을 엽니다 마을신문')
      assert.ok(main.items.every(item => !/^\d/.test(item.title)))
    }
  }
})

test('T-32 스포츠는 누르지 않고 나머지 탭을 저장·복원하며 피드 탭 재수집에도 유지한다', async t => {
  const env = await rankedFixture(t)
  const { doc, tabs, clicks } = env
  const initial = await collectPage({ doc })
  const page = await preloadTabs(initial, env)
  const ids = tabs.map(tab => tab.dataset.smId)
  const cachedIds = ids.filter((_, index) => index !== 1)
  assert.deepEqual(Object.keys(page.meta.tabItems), cachedIds)
  assert.deepEqual(clicks, [tabs[2], tabs[3], tabs[4], tabs[0]])
  assert.equal(tabs[0].getAttribute('aria-selected'), 'true', '원래 탭을 복원한다')
  const ranked = page.meta.tabItems[ids.at(-1)]
  assert.equal(ranked.length, 8)
  assert.ok(ranked.every(item => item.image && !item.source && !/^\d/.test(item.title)))
  const cachedView = buildWidgetView(page.model, page.meta, { selectedTabs: { [initial.meta.widgets.find(item => item.tabIds?.length === 5).key]: ids.at(-1) } })
  assert.equal(cachedView.main[0].items[0].title, ranked[0].title)
  tabs.at(-1).click()
  const refreshed = cacheSelectedTabs(await collectPage({ doc }), page.meta, doc)
  assert.deepEqual(Object.keys(refreshed.meta.tabItems), cachedIds)
  for (const id of cachedIds.slice(0, -1)) {
    assert.deepEqual(refreshed.meta.tabItems[id], page.meta.tabItems[id])
    for (const item of page.meta.tabItems[id]) {
      assert.deepEqual(refreshed.meta.actionMemory[item.id], page.meta.actionMemory[item.id])
    }
  }
  const main = buildWidgetView(refreshed.model, refreshed.meta).main[0]
  assert.equal(main.title, '오늘의 소식')
  assert.deepEqual(main.tabIds, ids)
  assert.equal(main.tabs.at(-1).selected, true)
  assert.equal(main.items[0].title, ranked[0].title)
})

test('T-32 피드에서 열어도 미리 읽은 다른 패널의 headline을 기억한다', async t => {
  const env = await rankedFixture(t)
  const { doc, tabs } = env
  tabs.at(-1).click()
  const initial = await collectPage({ doc })
  assert.equal(initial.meta.widgets.find(widget => widget.tabIds?.length === 5).role, 'feed')
  assert.equal(buildWidgetView(initial.model, initial.meta).main[0].title, '뉴스')
  const page = await preloadTabs(initial, env)
  const main = buildWidgetView(page.model, page.meta).main[0]
  assert.equal(main.title, '오늘의 소식')
  assert.equal(main.tabs.length, 5)
  assert.equal(main.tabs.at(-1).selected, true)
  assert.equal(tabs.at(-1).getAttribute('aria-selected'), 'true')
  assert.deepEqual(page.meta.headlineTabGroups, [tabs.map(tab => tab.dataset.smId)])
})

test('T-32 피드로 바뀐 기사 탭 묶음은 아래쪽 다른 탭 기사 목록에 밀리지 않는다', async t => {
  const env = await rankedFixture(t)
  const { doc, tabs } = env
  const page = await preloadTabs(await collectPage({ doc }), env)
  tabs.at(-1).click()
  const next = cacheSelectedTabs(await collectPage({ doc }), page.meta, doc)
  const board = next.meta.widgets.find(widget => widget.tabIds?.length === 5)
  const other = next.meta.widgets.find(widget => widget.kind === 'list' && widget.title === '뉴스')
  assert.equal(board.role, 'feed')
  Object.assign(other, { role: 'headline', tabIds: board.tabIds.slice(0, 2), top: (board.top ?? 0) + 1000 })
  assert.equal(buildWidgetView(next.model, next.meta).main[0].title, '오늘의 소식')
})

test('T-32 미리 읽을 수 없는 탭도 첫 headline을 기억하며 사라진 묶음은 잊는다', async t => {
  const env = await rankedFixture(t)
  const { doc, tabs, clicks } = env
  tabs.forEach(tab => tab.setAttribute('href', 'https://example.test/other'))
  const page = await preloadTabs(await collectPage({ doc }), env)
  assert.deepEqual(page.meta.tabItems, {})
  assert.deepEqual(clicks, [])
  tabs.at(-1).click()
  const refreshed = cacheSelectedTabs(await collectPage({ doc }), page.meta, doc)
  assert.equal(buildWidgetView(refreshed.model, refreshed.meta).main[0].title, '오늘의 소식')
  assert.equal(buildWidgetView(refreshed.model, refreshed.meta).main[0].tabs.length, 5)
  const board = doc.querySelector('.news-board')
  board.remove()
  const removed = cacheSelectedTabs(await collectPage({ doc }), refreshed.meta, doc)
  assert.deepEqual(removed.meta.headlineTabGroups, [])
  assert.deepEqual(removed.meta.tabItems, {})
  doc.querySelector('main').prepend(board)
  const returned = cacheSelectedTabs(await collectPage({ doc }), removed.meta, doc)
  assert.deepEqual(returned.meta.headlineTabGroups, [])
  assert.equal(buildWidgetView(returned.model, returned.meta).main[0].title, '뉴스')
})

test('T-32 모든 패널이 feed인 묶음은 주요 목록으로 고정하지 않는다', async t => {
  const env = await rankedFixture(t)
  const { doc, tabs } = env
  const popular = doc.querySelector('#popular ol')
  for (const panel of doc.querySelectorAll('.news-board [role="tabpanel"]')) {
    if (panel.id !== 'popular') panel.replaceChildren(popular.cloneNode(true))
  }
  const page = await preloadTabs(await collectPage({ doc }), env)
  assert.deepEqual(page.meta.headlineTabGroups, [])
  assert.equal(buildWidgetView(page.model, page.meta).main[0].title, '뉴스')
  tabs.at(-1).click()
  const refreshed = cacheSelectedTabs(await collectPage({ doc }), page.meta, doc)
  assert.deepEqual(refreshed.meta.headlineTabGroups, [])
  assert.equal(buildWidgetView(refreshed.model, refreshed.meta).main[0].title, '뉴스')
})

test('T-32 기억한 기사 탭이어도 product·directory는 주요 목록으로 고정하지 않는다', async t => {
  const { doc, tabs } = await rankedFixture(t)
  const first = await collectPage({ doc })
  tabs.at(-1).click()
  const page = cacheSelectedTabs(await collectPage({ doc }), first.meta, doc)
  const widget = page.meta.widgets.find(item => item.tabIds?.length === 5)
  for (const role of ['product', 'directory']) {
    widget.role = role
    assert.equal(buildWidgetView(page.model, page.meta).main[0].title, '뉴스')
  }
})

test('T-32 숨은 "위,"와 두 묶음으로 나뉜 순위 목록도 숫자 없이 1위부터 차례로 보여 준다', async t => {
  const { doc, tabs } = await rankedFixture(t)
  tabs.at(-1).click()
  const panel = doc.getElementById('popular')
  const titles = [...panel.querySelectorAll('a')].map((_, i) => `${'긴'.repeat(i === 4 ? 12 : 1)} 마을 소식 제목을 차례대로 보여 줍니다 ${'가나다라마바사아'[i]}`)
  const row = (title, i) => `<li><a href="/popular/${i + 1}"><em>${i + 1} <span style="display:none">위,</span></em>`
    + `<div><strong>${title}</strong></div><img src="https://images.example.test/p${i}.jpg" width="137" height="77" alt=""></a></li>`
  panel.innerHTML = `<div>${[0, 4].map(start => `<div class="half"><div><ul>${titles.slice(start, start + 4)
    .map((title, i) => row(title, start + i)).join('')}</ul></div></div>`).join('')}</div>`
  const { meta } = await collectPage({ doc })
  assert.deepEqual(meta.widgets.find(widget => widget.tabIds?.length === 5).items.map(item => item.title), titles)
})

test('T-32 순위 구분 표시 없는 숫자·소수·날짜·제목의 1위는 보존한다', async t => {
  const { doc, tabs } = await rankedFixture(t)
  tabs.at(-1).click()
  const titles = [
    '2026년 우리 마을에서 새롭게 시작하는 문화 행사',
    '3.1운동을 기억하는 주민 전시회가 열립니다',
    '2.5배 넓어진 도서관에서 주민 강좌를 엽니다',
    '1위에 오른 지역 선수의 특별한 훈련 이야기',
    '10 가지 생활 속 안전 수칙을 함께 알아봅니다',
    '12월 주민 센터 문화 강좌 신청을 시작합니다',
    '주민들이 직접 뽑은 인기 1위 도서가 공개됐습니다',
    '3위권 진입을 목표로 하는 우리 마을 선수들',
  ]
  doc.querySelectorAll('#popular a').forEach((link, i) => { link.lastChild.textContent = titles[i] })
  const page = await collectPage({ doc })
  assert.deepEqual(page.meta.widgets.find(widget => widget.tabIds?.length === 5).items.map(item => item.title), titles)
})

test('T-31 온도만 있는 기사·동영상 제목은 날씨 링크가 아니다', () => {
  for (const label of [
    '[날씨] 서울 33℃·구미 37℃, 전국 폭염·소나기...내일은 중부 중심 폭우',
    '서울 33℃ 비디오 보기', '서울 33℃ 기록에 눈길', '현재 6.5°C',
    '최고 인기 영상 서울 33℃',
  ]) assert.deepEqual(linkWidgets([{ id: 'news', label }]), [], label)
  const widgets = linkWidgets([
    { id: 'news', label: '[날씨] 서울 33℃·구미 37℃, 전국 폭염·소나기' },
    { id: 'weather', label: '5.2° 맑음 최저기온 -3° 최고기온 6°' },
  ])
  assert.equal(widgets[0].key, 'weather')
  assert.deepEqual(widgets[0].weather, { temp: '5.2°', state: '맑음', high: '6°', low: '-3°', extra: '' })
})

test('T-31 날씨 상태 또는 최고·최저 기온이 있으면 날씨 링크로 유지한다', () => {
  for (const state of ['맑음', '흐림', '구름', '구름많음', '비', '눈']) {
    const [widget] = linkWidgets([{ id: 'weather', label: `6.5°C ${state}` }])
    assert.equal(widget.weather.temp, '6.5°C')
    assert.equal(widget.weather.state, state)
  }
  for (const range of ['최고 8°', '최저기온 -3°']) {
    assert.equal(linkWidgets([{ id: 'weather', label: `6.5°C ${range}` }])[0].kind, 'weather')
  }
})

test('위젯: 제목·출처·사진과 넘기기 조작을 수집한다', async t => {
  const doc = await loadFixture(t, 'easy-widgets')
  const { model, meta } = await collectPage({ doc })
  const list = meta.widgets.find(widget => widget.kind === 'list' && widget.topic === 'news')
  assert.equal(list.items.length, 8)
  assert.equal(list.items[0].title, '지역 주민이 함께 준비한 봄맞이 축제가 이번 주말에 열립니다')
  assert.equal(list.items[0].source, '마을신문')
  assert.equal(list.items[0].image, 'https://images.example.test/news.jpg')
  assert.equal(list.items[1].image, null)
  assert.equal(list.items[2].image, null)
  assert.equal(list.pager.current, 1)
  assert.equal(list.pager.total, 17)
  for (const id of [list.pager.prevId, list.pager.nextId]) {
    assert.ok(doc.querySelector(`[data-sm-id="${id}"]`))
    assert.ok(!model.actions.some(action => action.id === id), 'T-09의 숨긴 조작은 유지한다')
  }
  const again = await collectPage({ doc })
  assert.deepEqual(again.meta.widgets, meta.widgets, '재수집해도 위젯 대상 ID를 유지한다')
})

test('위젯: 날씨 위치 제거, 증권 세 줄과 등락, 현재 순위', async t => {
  const doc = await loadFixture(t, 'easy-widgets')
  const { meta } = await collectPage({ doc })
  const weather = meta.widgets.find(widget => widget.kind === 'weather')
  assert.deepEqual(weather.weather, { temp: '8°C', state: '흐림', high: '6°', low: '3°', extra: '미세먼지 보통 · 초미세먼지 좋음' })
  assert.ok(!JSON.stringify(weather).includes('가상동'))
  const stock = meta.widgets.find(widget => widget.kind === 'stock')
  assert.equal(stock.stock.length, 3)
  assert.deepEqual(stock.stock.map(row => row.dir), ['down', 'up', 'down'])
  assert.equal(stock.stock[2].name, '코스피200')
  const rank = meta.widgets.find(widget => widget.kind === 'rank')
  assert.equal(rank.rank.no, 9)
  assert.equal(rank.rank.text, '주민 축제 개막')
  assert.ok(rank.rank.nextId)
})

test('위젯: 광고·숨긴 항목 제외, 한쪽 넘기기 없는 경우 페이지 수 미표시', async t => {
  const doc = await loadFixture(t, 'easy-widgets')
  doc.querySelector('[aria-label="이전"]').remove()
  const list = doc.querySelector('.stories')
  const ad = list.cloneNode(true)
  ad.className = 'advertisement'
  doc.body.append(ad)
  list.lastElementChild.hidden = true
  const { meta } = await collectPage({ doc })
  const widget = meta.widgets.find(item => item.topic === 'news')
  assert.equal(widget.items.length, 7)
  assert.equal(widget.pager.current, null)
  assert.equal(widget.pager.total, null)
  assert.equal(meta.widgets.filter(item => item.topic === 'news').length, 1)
})

test('T-29 실시간 순위: 제목 붙은 상자의 숨은 줄까지 1~10위를 읽고 꼬리를 뗀다', async t => {
  const doc = await loadFixture(t, 'rank-titled')
  const { meta } = await collectPage({ doc })
  const ranks = meta.widgets.filter(widget => widget.kind === 'rank')
  assert.equal(ranks.length, 1)
  const [rank] = ranks
  assert.equal(rank.title, '실시간 트렌드')
  assert.deepEqual(rank.rank.items.map(item => item.no), [1, 2, 3, 4, 5, 6])
  assert.deepEqual(rank.rank.items.map(item => item.text).slice(0, 5),
    ['가상 가수 새 앨범', '동지 팥죽', '가상 시장 개장', '가상 지수 하락 출발', '연예인들한테만 차가운 가상 배우'])
  assert.deepEqual(rank.rank.items.map(item => item.trend).slice(0, 4), ['', 'up', 'new', 'down'])
  assert.equal(rank.rank.no, 1)
  assert.ok(!JSON.stringify(rank).includes('학생 총회'), '제목 없는 "많이 본" 번호 목록은 순위로 잡지 않는다')
})

test('T-35 언론사·댓글 링크가 함께 있는 기사 카드는 묶음으로 보지 않는다', async t => {
  const doc = await loadFixture(t, 'easy-widgets-ranked')
  doc.body.innerHTML = `<main><section><h2>오늘의 뉴스</h2><ul>${[1, 2, 3, 4].map(n => `<li>
    <img src="https://images.example.test/${n}.jpg" alt=""><a href="/news/${n}">${n}번째 기사 제목은 이렇게 길어요</a>
    <a href="/press/${n}">가나일보</a><a href="/news/${n}/comments">댓글 ${n}</a></li>`).join('')}</ul></section></main>`
  const { meta } = await collectPage({ doc })
  const [list] = meta.widgets.filter(widget => widget.kind === 'list')
  assert.deepEqual(list.items.map(item => item.title), [1, 2, 3, 4].map(n => `${n}번째 기사 제목은 이렇게 길어요`))
})
