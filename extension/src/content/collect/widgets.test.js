import test from 'node:test'
import assert from 'node:assert/strict'
import { collectPage } from './index.js'
import { loadFixture } from './fixture.js'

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
