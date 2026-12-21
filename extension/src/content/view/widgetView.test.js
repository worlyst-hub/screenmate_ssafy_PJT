import test from 'node:test'
import assert from 'node:assert/strict'
import { collectPage } from '../collect/index.js'
import { loadFixture } from '../collect/fixture.js'
import { buildWidgetView } from './widgetView.js'

const isSequential = view => assert.deepEqual(view.numbers.map(item => item.no), view.numbers.map((_, i) => i + 1))

test('T-26 포털 첫 화면: 검색 → 서비스 4칸 → 뉴스 3개 → 더 보기, 번호 9개 이하', async t => {
  const { model, meta } = await collectPage({ doc: await loadFixture(t, 'portal-header-shortcuts') })
  const view = buildWidgetView(model, meta)
  assert.deepEqual(view.numbers.map(item => item.kind),
    ['search', 'action', 'action', 'action', 'action', 'action', 'action', 'action', 'others'])
  isSequential(view)
  assert.ok(view.numbers.length <= 9)
  assert.deepEqual(view.shortcuts.map(item => item.no), [2, 3, 4, 5])
  assert.deepEqual(view.shortcuts.map(item => item.id), meta.shortcuts.slice(0, 4))
  assert.equal(view.main[0].role, 'headline')
  assert.deepEqual(view.main[0].items.map(item => item.no), [6, 7, 8])
  assert.deepEqual(view.main[0].tabs, [])
  assert.equal(view.others.no, 9)
  assert.equal(view.others.label, '더 보기')
  // 날씨·증시는 관심사 없이도 오른쪽 정보 카드(번호 없음)
  assert.deepEqual(view.side.map(widget => widget.kind), ['weather', 'stock', 'account'])
  assert.match(view.side.at(-1).note, /9번 더 보기/)
  // 남은 바로가기·계정·다른 목록은 더 보기 카드로
  assert.ok(['다른 서비스', '내 계정', '생활 이야기', '생활 물품'].every(title => view.others.labels.includes(title)))
  const opened = buildWidgetView(model, meta, { expanded: { others: true } })
  isSequential(opened)
  assert.equal(opened.others.cards[0].no, 10)
  const rest = opened.extraCategories.find(card => card.title === '다른 서비스')
  assert.deepEqual(rest.groups[0].actions.map(action => action.id), meta.shortcuts.slice(4))
})

test('T-26 주요 목록은 상품·피드·목록판이 아닌 기사 제목 목록에서 고른다', async t => {
  const { model, meta } = await collectPage({ doc: await loadFixture(t, 'portal-duplicates') })
  assert.equal(meta.widgets.filter(widget => widget.kind === 'list')[0].role, 'product')
  const view = buildWidgetView(model, meta)
  assert.equal(view.main[0].title, '오늘의 소식')
  assert.ok(view.others.labels.includes('생활 물품'))
  const directory = { ...meta, widgets: meta.widgets.map(widget => widget.title === '오늘의 소식'
    ? { ...widget, role: 'directory' } : widget) }
  assert.notEqual(buildWidgetView(model, directory).main[0].role, 'directory')
})

test('T-26 ★ 추천은 서비스 칸에 표시하거나 마지막 칸을 바꾼다', async t => {
  const { model, meta } = await collectPage({ doc: await loadFixture(t, 'portal-header-shortcuts') })
  const inside = buildWidgetView(model, meta, { recommendations: [{ id: meta.shortcuts[1], reason: '자주 눌렀어요' }] })
  assert.equal(inside.shortcuts[1].recommended, true)
  assert.equal(inside.shortcuts[1].reason, '자주 눌렀어요')
  const other = meta.shortcuts[6]
  const outside = buildWidgetView(model, meta, { recommendations: [{ id: other, reason: '이용자가 많이 눌러요' }] })
  assert.deepEqual(outside.shortcuts.map(item => item.id), [...meta.shortcuts.slice(0, 3), other])
  assert.equal(outside.shortcuts[3].no, 5)
  assert.ok(outside.numbers.some(item => item.target === other && item.kind === 'action'))
  isSequential(outside)
})

test('바로가기가 없으면 뉴스를 더 보여 주고 연속 번호를 매긴다', async t => {
  const { model, meta } = await collectPage({ doc: await loadFixture(t, 'easy-widgets') })
  const view = buildWidgetView(model, meta)
  assert.equal(view.main.length, 1)
  assert.equal(view.main[0].topic, 'news')
  assert.equal(view.main[0].items.length, 6)
  assert.equal(view.numbers[0].kind, 'search')
  isSequential(view)
  assert.ok(view.numbers.length <= 9)
  assert.deepEqual(view.side.map(widget => widget.kind), ['weather', 'stock', 'rank', 'account'])
  assert.ok(view.side.every(widget => !widget.next))
  assert.ok(view.others.labels.includes('쇼핑'))
  assert.equal(view.others.labels.filter(title => title === '실시간').length, 1)
})

test('관심 탭은 "더 보기" 안 뉴스 카드 맨 앞에 두고 원래 선택 상태와 모델을 보존한다', async t => {
  const { model, meta } = await collectPage({ doc: await loadFixture(t, 'easy-widgets') })
  const before = JSON.stringify({ model, meta })
  const view = buildWidgetView(model, meta, { interests: { mode: 'manual', topics: ['news', 'weather', 'finance'] } })
  const news = view.extraCategories.find(card => card.title === '오늘의 소식 더 보기')
  const tabs = news.groups[0].actions
  assert.equal(tabs[0].label, '뉴스')
  assert.equal(tabs[0].selected, false)
  assert.equal(tabs.find(tab => tab.label === '스포츠').selected, true)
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
  assert.deepEqual(lists[0].tabIds.map(id => meta.labels[id] || model.actions.find(action => action.id === id).label),
    ['뉴스', '스포츠', '연예'])
  assert.equal(lists[0].pager.total, 9)
})

test('스포츠 탭처럼 사진 기사 2개 + 글자 기사 + 옆 스코어보드 상자가 있어도 오늘의 소식 위젯을 고른다', async t => {
  const { model, meta } = await collectPage({ doc: await loadFixture(t, 'easy-widgets-sports') })
  const view = buildWidgetView(model, meta)
  assert.equal(view.main[0].title, '오늘의 소식')
  assert.equal(meta.widgets.find(widget => widget.title === '오늘의 소식').items.length, 11)
  const news = view.extraCategories.find(card => card.title === '오늘의 소식 더 보기')
  assert.deepEqual(news.groups[0].actions.map(tab => tab.label), ['뉴스', '스포츠', '연예'])
})
