import test from 'node:test'
import assert from 'node:assert/strict'
import { collectPage } from '../collect/index.js'
import { loadFixture } from '../collect/fixture.js'
import { buildWidgetView } from './widgetView.js'

test('관심사 없음: 가장 큰 목록, 금융은 다른 것에 두고 연속 번호를 매긴다', async t => {
  const { model, meta } = await collectPage({ doc: await loadFixture(t, 'easy-widgets') })
  const view = buildWidgetView(model, meta)
  assert.equal(view.main.length, 1)
  assert.equal(view.main[0].topic, 'news')
  assert.equal(view.main[0].items.length, 6)
  assert.equal(view.main[0].hiddenCount, 2)
  assert.equal(view.interestBar.mode, null)
  assert.deepEqual(view.side.map(widget => widget.kind), ['account', 'rank', 'weather'])
  assert.ok(view.others.labels.includes('증권'))
  assert.deepEqual(view.numbers.map(item => item.no), view.numbers.map((_, i) => i + 1))
  assert.equal(view.numbers[0].kind, 'search')
  const expanded = buildWidgetView(model, meta, { expanded: { [view.main[0].key]: true, others: true } })
  assert.equal(expanded.main[0].items.length, 8)
  assert.equal(expanded.main[0].more, null)
  assert.ok(expanded.others.cards.some(card => card.title === '증권'))
  assert.ok(expanded.others.cards.length)
  assert.deepEqual(expanded.numbers.map(item => item.no), expanded.numbers.map((_, i) => i + 1))
})

test('관심 탭은 맨 앞으로 표시만 하고 원래 선택 상태와 모델을 보존한다', async t => {
  const { model, meta } = await collectPage({ doc: await loadFixture(t, 'easy-widgets') })
  const before = JSON.stringify({ model, meta })
  const view = buildWidgetView(model, meta, { interests: { mode: 'manual', topics: ['news', 'weather', 'finance'] } })
  assert.equal(view.main[0].tabs[0].label, '뉴스')
  assert.equal(view.main[0].tabs[0].selected, false)
  assert.equal(view.main[0].tabs.find(tab => tab.label === '스포츠').selected, true)
  assert.deepEqual(view.side.map(widget => widget.kind), ['account', 'rank', 'weather', 'stock'])
  assert.equal(JSON.stringify({ model, meta }), before)
  const shopping = buildWidgetView(model, meta, { interests: { mode: 'auto', topics: ['shopping', 'blog'] } })
  assert.equal(shopping.main[0].topic, 'shopping')
})

test('목록 메타가 없거나 알림이 있으면 T-09 화면을 쓴다', async t => {
  const { model, meta } = await collectPage({ doc: await loadFixture(t, 'public') })
  assert.equal(buildWidgetView(model, { ...meta, widgets: [] }), null)
  const widgets = [{ key: 'x', kind: 'list', items: [{}, {}, {}] }]
  assert.equal(buildWidgetView(model, { ...meta, widgets, dialog: { blockIds: ['b1'], actionIds: [] } }), null)
})

test('사진·출처가 없는 링크 모음은 위젯이 아니라 T-09 화면을 쓴다', async t => {
  const { model, meta } = await collectPage({ doc: await loadFixture(t, 'easy-home') })
  assert.equal(meta.widgets.filter(widget => widget.kind === 'list').length, 0)
  assert.equal(buildWidgetView(model, meta), null)
})

test('큰 상자 안 여러 구역: 가까운 제목 상자로 나누고, 숨긴 제목을 이름으로, 같은 제목 목록은 제외', async t => {
  const { model, meta } = await collectPage({ doc: await loadFixture(t, 'easy-widgets-nested') })
  const lists = meta.widgets.filter(widget => widget.kind === 'list')
  assert.deepEqual(lists.map(widget => widget.title), ['오늘의 소식', '쇼핑'])
  const view = buildWidgetView(model, meta)
  assert.equal(view.main[0].title, '오늘의 소식')
  assert.deepEqual(view.main[0].tabs.map(tab => tab.label), ['뉴스', '스포츠', '연예'])
  assert.equal(view.main[0].pager.total, 9)
})

test('스포츠 탭처럼 사진 기사 2개 + 글자 기사 + 옆 스코어보드 상자가 있어도 오늘의 소식 위젯을 고른다', async t => {
  const { model, meta } = await collectPage({ doc: await loadFixture(t, 'easy-widgets-sports') })
  const view = buildWidgetView(model, meta)
  assert.equal(view.main[0].title, '오늘의 소식')
  assert.equal(meta.widgets.find(widget => widget.title === '오늘의 소식').items.length, 11)
  assert.deepEqual(view.main[0].tabs.map(tab => tab.label), ['뉴스', '스포츠', '연예'])
})
