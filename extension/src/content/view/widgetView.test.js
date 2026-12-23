import test from 'node:test'
import assert from 'node:assert/strict'
import { collectPage } from '../collect/index.js'
import { loadFixture } from '../collect/fixture.js'
import { buildWidgetView } from './widgetView.js'

const isSequential = view => assert.deepEqual(view.numbers.map(item => item.no), view.numbers.map((_, i) => i + 1))

test('T-29 포털 첫 화면: 검색 → 서비스 4칸 → 주요 목록 8개까지 → 더 보기, 번호 연속', async t => {
  const { model, meta } = await collectPage({ doc: await loadFixture(t, 'portal-header-shortcuts') })
  const view = buildWidgetView(model, meta)
  const count = view.main[0].items.length
  assert.ok(count >= 3 && count <= 8)
  const account = view.side.find(widget => widget.kind === 'account')
  // T-30: 로그인·회원가입은 오른쪽 내 계정 칸에 번호 버튼으로(주요 목록 다음 번호)
  assert.ok(account.accounts.length >= 1 && account.accounts.length <= 2)
  assert.deepEqual(account.accounts.map(item => item.no), account.accounts.map((_, i) => 6 + count + i))
  const extra = account.accounts.length
  assert.deepEqual(view.numbers.map(item => item.kind),
    ['search', ...Array(4 + count + extra).fill('action'), 'others'])
  isSequential(view)
  assert.deepEqual(view.shortcuts.map(item => item.no), [2, 3, 4, 5])
  assert.deepEqual(view.shortcuts.map(item => item.id), meta.shortcuts.slice(0, 4))
  assert.equal(view.main[0].role, 'headline')
  assert.deepEqual(view.main[0].items.map(item => item.no), Array.from({ length: count }, (_, i) => 6 + i))
  assert.deepEqual(view.main[0].tabs, [])
  assert.equal(view.others.no, 6 + count + extra)
  assert.equal(view.others.label, '더 보기')
  // 날씨·증시는 관심사 없이도 오른쪽 정보 카드(번호 없음)
  assert.deepEqual(view.side.map(widget => widget.kind), ['weather', 'stock', 'account'])
  const restAccounts = meta.accounts.length - extra
  if (restAccounts) assert.match(account.note, new RegExp(`${view.others.no}번 더 보기`))
  else assert.equal(account.note, '')
  // 남은 바로가기·다른 목록은 더 보기 카드로
  assert.ok(['다른 서비스', '생활 이야기', '생활 물품'].every(title => view.others.labels.includes(title)))
  assert.equal(view.others.labels.includes('내 계정'), restAccounts > 0)
  const opened = buildWidgetView(model, meta, { expanded: { others: true } })
  isSequential(opened)
  assert.equal(opened.others.cards[0].no, 7 + count + extra)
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

test('바로가기가 없어도 주요 목록은 8개까지이며 연속 번호를 매긴다', async t => {
  const { model, meta } = await collectPage({ doc: await loadFixture(t, 'easy-widgets') })
  const view = buildWidgetView(model, meta)
  assert.equal(view.main.length, 1)
  assert.equal(view.main[0].topic, 'news')
  assert.equal(view.main[0].items.length, Math.min(8, meta.widgets.find(widget => widget.key === view.main[0].key).items.length))
  assert.equal(view.numbers[0].kind, 'search')
  isSequential(view)
  assert.deepEqual(view.side.map(widget => widget.kind), ['weather', 'stock', 'rank', 'account'])
  assert.ok(view.side.every(widget => !widget.next))
  assert.ok(view.others.labels.includes('쇼핑'))
  assert.equal(view.others.labels.filter(title => title === '실시간').length, 0)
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
  assert.ok(shopping.main[0].tabs[0].interested, '관심 주제가 있는 탭 묶음을 우선한다')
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

test('T-28 저장된 관심 탭 세 기사·탭 순서·선택 전환과 중복 제거', async t => {
  const { model, meta } = await collectPage({ doc: await loadFixture(t, 'portal-header-shortcuts') })
  const list = meta.widgets.find(widget => widget.role === 'headline')
  list.tabIds = ['tab-news', 'tab-sports', 'tab-finance']
  model.actions.push(...list.tabIds.map((id, i) => ({ id, label: ['뉴스', '스포츠', '경제'][i] })))
  meta.selectedTabs = ['tab-news']
  meta.tabItems = Object.fromEntries(list.tabIds.map((id, tab) => [id, Array.from({ length: 5 }, (_, i) =>
    ({ id: `${id}-${i}`, title: `${tab}분류의 서로 다른 기사 ${i}`, href: `https://example.test/${tab}/${i}` }))]))
  meta.widgets.push({ ...list, key: 'duplicate', title: '스포츠', tabIds: [], items: meta.tabItems['tab-sports'].map(item => ({ ...item, id: `copy-${item.id}` })) })
  const before = JSON.stringify({ model, meta })
  const options = { interests: { topics: ['sports', 'finance'] }, expanded: { others: true } }
  const view = buildWidgetView(model, meta, options)
  assert.deepEqual(view.main[0].tabs.map(tab => tab.label), ['스포츠', '경제', '뉴스'])
  assert.deepEqual(view.main[0].items.map(item => item.id), meta.tabItems['tab-sports'].map(item => item.id))
  assert.deepEqual(view.main[0].items.map(item => item.no), [6, 7, 8, 9, 10])
  const articles = view.others.cards.flatMap(card => card.groups.flatMap(group => group.actions))
  assert.ok(view.main[0].items.every(item => !articles.some(action => action.label === item.title)))
  const full = view.others.cards.find(card => card.title === `${list.title} 더 보기`)
  // 15개 중 첫 화면에 보인 5개를 뺀 나머지
  assert.equal(full.groups.find(group => group.kind === 'articles').actions.length, 10)
  assert.equal(view.others.cards.some(card => card.title === '스포츠'), false)
  const changed = buildWidgetView(model, meta, { ...options, selectedTabs: { [list.key]: 'tab-finance' } })
  assert.deepEqual(changed.main[0].items.map(item => item.id), meta.tabItems['tab-finance'].map(item => item.id))
  const original = buildWidgetView(model, meta)
  assert.equal(original.main[0].tabs.find(tab => tab.selected).id, 'tab-news')
  assert.equal(JSON.stringify({ model, meta }), before)
  isSequential(view)
  isSequential(original)
})

test('T-28 같은 이름 병합·세 개 미만 제거·역할 이름·관심순·최대 열 카드', async t => {
  const { model, meta } = await collectPage({ doc: await loadFixture(t, 'portal-header-shortcuts') })
  const widget = (key, title, count, role = 'headline', topic = null) => ({ key, title, kind: 'list', role, topic, tabIds: [],
    items: Array.from({ length: count }, (_, i) => ({ id: `${key}-${i}`, title: `${key}의 항목 ${i}` })) })
  meta.widgets.push(widget('p1', '기사', 2, 'product'), widget('p2', '기사', 2, 'product'),
    widget('tiny', '작은 카드', 2), widget('feed', '기사', 3, 'feed'), widget('video', '기사', 3))
  meta.widgets.at(-1).items[0].title = '지역 소식 재생시간 03:12'
  let view = buildWidgetView(model, meta, { expanded: { others: true } })
  assert.equal(view.others.cards.filter(card => card.title === '쇼핑').length, 1)
  assert.equal(view.others.cards.find(card => card.title === '쇼핑').count, 4)
  assert.ok(view.others.cards.some(card => card.title === '읽을거리'))
  assert.ok(view.others.cards.some(card => card.title === '동영상'))
  assert.ok(!view.others.cards.some(card => card.title === '작은 카드'))
  meta.widgets.push(...Array.from({ length: 15 }, (_, i) => widget(`extra-${i}`, `추가 ${i}`, i + 6, 'feed', i === 0 ? 'finance' : null)))
  view = buildWidgetView(model, meta, { interests: { topics: ['finance'] }, expanded: { others: true } })
  assert.equal(view.others.cards.length, 10)
  assert.equal(view.others.cards.at(-1).title, '그 밖의 것')
  // 관심 주제 목록(추가 0, 6개)은 주요 목록에 모두 보여 더 보기 카드가 남지 않는다.
  assert.ok(view.main[0].topic === 'finance' || view.others.cards[0].topic === 'finance')
  assert.ok(view.others.cards.at(-1).groups.length > 1)
  isSequential(view)
})

test('T-28 첫 화면 서비스와 주소·제목이 같은 다른 ID도 제외한다', async t => {
  const { model, meta } = await collectPage({ doc: await loadFixture(t, 'portal-header-shortcuts') })
  const first = model.actions.find(action => action.id === meta.shortcuts[0])
  meta.actionMemory = { [first.id]: { href: 'https://example.test/service' }, copy: { href: 'https://example.test/service' } }
  meta.widgets.push({ key: 'copies', kind: 'list', role: 'feed', title: '중복 모음', tabIds: [], items: [
    { id: 'copy', title: meta.labels[first.id] || first.label },
    ...Array.from({ length: 3 }, (_, i) => ({ id: `other-${i}`, title: `다른 항목 ${i}` })),
  ] })
  const view = buildWidgetView(model, meta, { expanded: { others: true } })
  const card = view.others.cards.find(card => card.title === '중복 모음')
  assert.equal(card.count, 3)
  assert.ok(!card.groups.flatMap(group => group.actions).some(action => action.id === 'copy'))
})

test('T-29 탭 묶음은 관심사와 상관없이 주요 목록이고, 탭 이름 꼬리는 보이지 않는다', async t => {
  const { model, meta } = await collectPage({ doc: await loadFixture(t, 'easy-widgets') })
  const tabbed = meta.widgets.find(widget => widget.tabIds?.length >= 2)
  meta.widgets.push({ key: 'sports-only', kind: 'list', role: 'headline', title: '스포츠', topic: 'sports', tabIds: [],
    items: Array.from({ length: 5 }, (_, i) => ({ id: `sp-${i}`, title: `관심 스포츠 기사 ${i}` })) })
  meta.labels = { ...meta.labels, [tabbed.tabIds[1]]: '스포츠 (2번째)' }
  const view = buildWidgetView(model, meta, { interests: { topics: ['sports'] } })
  assert.equal(view.main[0].key, tabbed.key)
  assert.ok(view.main[0].tabs.every(tab => !/번째\)/.test(tab.label)))
  assert.equal(view.main[0].tabs[0].label, '스포츠', '관심 탭이 맨 앞')
  isSequential(view)
})

test('T-29 이용 기록이 아닌 기본 추천은 ★ 서비스 칸을 만들지 않는다', async t => {
  const { model, meta } = await collectPage({ doc: await loadFixture(t, 'portal-header-shortcuts') })
  const other = meta.shortcuts[6]
  const byDefault = buildWidgetView(model, meta, { recommendations: [{ id: other, reason: '화면 위쪽의 주요 버튼이에요' }] })
  assert.deepEqual(byDefault.shortcuts.map(item => item.id), meta.shortcuts.slice(0, 4))
  assert.ok(byDefault.shortcuts.every(item => !item.recommended))
  const byKind = buildWidgetView(model, meta, { recommendations: [{ id: other, reason: '아무 이유', reason_type: 'structure' }] })
  assert.ok(byKind.shortcuts.every(item => !item.recommended))
  const used = buildWidgetView(model, meta, { recommendations: [{ id: other, reason: '자주 눌렀어요' }] })
  assert.equal(used.shortcuts[3].id, other)
})

test('T-30 실시간 순위 줄은 화면이 잰 수만큼 번호 버튼, 계정은 로그인·회원가입 먼저', async t => {
  const { model, meta } = await collectPage({ doc: await loadFixture(t, 'easy-widgets') })
  const rank = meta.widgets.find(widget => widget.kind === 'rank')
  rank.rank = { ...rank.rank, items: Array.from({ length: 10 }, (_, i) =>
    ({ no: i + 1, text: `순위 ${i + 1}`, trend: '', id: i === 1 ? rank.key : null, href: i === 9 ? '' : `https://example.test/t/${i + 1}` })) }
  model.actions.push({ id: 'acc-find', label: '아이디 찾기' }, { id: 'acc-join', label: '회원가입' }, { id: 'acc-login', label: '로그인' })
  meta.accounts = ['acc-find', 'acc-join', 'acc-login']
  const view = buildWidgetView(model, meta, { rankLimit: 8 })
  const side = view.side.find(widget => widget.kind === 'rank')
  assert.equal(side.lines.length, 8)
  assert.equal(side.total, 10)
  assert.equal(side.lines[0].target, 'rank:1')
  assert.equal(side.lines[1].target, rank.key, '보이는 줄은 원래 ID')
  const last = view.main[0].items.at(-1).no
  assert.deepEqual(side.lines.map(line => line.actionNo), Array.from({ length: 8 }, (_, i) => last + 1 + i))
  const account = view.side.find(widget => widget.kind === 'account')
  assert.deepEqual(account.accounts.map(item => item.label), ['로그인', '회원가입'])
  assert.equal(account.accounts[0].no, last + 9)
  assert.match(account.note, new RegExp(`${view.others.no}번 더 보기`))
  isSequential(view)
  assert.equal(buildWidgetView(model, meta, { rankLimit: 1 }).side.find(widget => widget.kind === 'rank').lines.length, 1)
})

test('다음에서 검색창과 중복된 검색 추천과 바로가기는 카드에서 제외한다', async t => {
  const { model, meta } = await collectPage({ doc: await loadFixture(t, 'portal-header-shortcuts', 'https://www.daum.net/?t__nil_top=refresh') })
  const id = model.inputs.find(input => input.id === meta.searchInputId).submit_id
  meta.shortcuts.unshift(id)
  const view = buildWidgetView(model, meta, { recommendations: [{ id, reason: '자주 선택함' }] })
  assert.ok(view.search)
  assert.ok(!view.shortcuts.some(item => item.id === id))
  assert.equal(view.numbers.filter(item => item.kind === 'search').length, 1)
  isSequential(view)
})
