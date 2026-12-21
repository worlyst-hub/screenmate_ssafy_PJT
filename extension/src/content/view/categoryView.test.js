import test from 'node:test'
import assert from 'node:assert/strict'
import { collectPage } from '../collect/index.js'
import { loadFixture } from '../collect/fixture.js'
import { buildCategoryView, FIRST_LIMIT, PAGE_SIZE } from './categoryView.js'
import { wordGroup } from './categoryWords.js'

const sequential = view => assert.deepEqual(view.numbers.filter(item => item.no > 0).map(item => item.no),
  view.numbers.filter(item => item.no > 0).map((_, i) => i + 1))
const titles = view => view.cards.map(card => card.title)

test('T-27 첫 화면: 검색 1번, 카테고리 2번부터, 넘치면 마지막 "더 보기", 정보 카드는 번호 없음', async t => {
  const { model, meta } = await collectPage({ doc: await loadFixture(t, 'portal-header-shortcuts') })
  const view = buildCategoryView(model, meta)
  assert.equal(view.screen, 'categories')
  assert.equal(view.numbers[0].kind, 'search')
  sequential(view)
  assert.equal(view.cards.length, FIRST_LIMIT + 1)
  assert.equal(view.cards.at(-1).title, '더 보기')
  assert.equal(view.cards[0].title, '서비스 바로가기')
  assert.deepEqual(view.cards[0].items.map(item => item.id), meta.shortcuts)
  assert.deepEqual(view.info.map(widget => widget.kind), ['weather', 'stock'])
  assert.ok(view.numbers.every(item => !view.info.some(widget => widget.key === item.target)))
  // 더 보기 안에는 나머지 카테고리가 하위 묶음으로
  const more = view.cards.at(-1)
  const inside = buildCategoryView(model, meta, { path: ['more'] })
  assert.equal(inside.carouselKind, 'groups')
  assert.deepEqual(inside.carousel.map(card => card.title), more.groups.map(group => group.title).slice(0, PAGE_SIZE))
  assert.ok(inside.carousel.some(card => card.title === '내 계정'))
})

test('T-27 탭 하나 = 카테고리 하나, 고른 탭만 내용이 있고 나머지는 눌러서 불러온다', async t => {
  const { model, meta } = await collectPage({ doc: await loadFixture(t, 'easy-widgets-nested') })
  const view = buildCategoryView(model, meta)
  for (const name of ['뉴스', '스포츠', '연예']) assert.ok(titles(view).includes(name), name)
  const tabs = view.cards.filter(card => card.tag === '탭' && ['뉴스', '스포츠', '연예'].includes(card.title))
  assert.equal(tabs.filter(card => !card.needsOpen).length, 1)
  const waiting = tabs.find(card => card.needsOpen)
  assert.equal(waiting.key, `tab:${waiting.tabId}`)
  const loading = buildCategoryView(model, meta, { path: [waiting.key] })
  assert.equal(loading.loading, true)
  const loaded = buildCategoryView(model, { ...meta, selectedTabs: [waiting.tabId] }, { path: [waiting.key] })
  assert.ok(loaded.articles.length >= 3)
  assert.deepEqual(loaded.articles.map(item => item.no), loaded.articles.map((_, i) => i + 1))
  assert.equal(loaded.numbers[0].kind, 'back')
})

test('T-27 같은 이름 구역은 합치고, 바로가기 이름 접두어는 탭 제목에서 뺀다', async t => {
  const { model, meta } = await collectPage({ doc: await loadFixture(t, 'portal-duplicates') })
  const view = buildCategoryView(model, meta)
  assert.equal(new Set(titles(view)).size, titles(view).length)
  assert.ok(titles(view).every(title => !title.includes(' · ')))
  assert.ok(titles(view).includes('서비스 바로가기'))
})

test('T-27 2단계: 기사는 목록 8개 + 더 보기, 서비스는 캐러셀 8장 + 9번 다음 묶음', async t => {
  const { model, meta } = await collectPage({ doc: await loadFixture(t, 'portal-header-shortcuts') })
  const home = buildCategoryView(model, meta)
  const news = home.cards.find(card => card.kind === 'articles' && card.count > PAGE_SIZE)
  const list = buildCategoryView(model, meta, { path: [news.key] })
  assert.equal(list.articles.length, PAGE_SIZE)
  assert.equal(list.more.no, PAGE_SIZE + 1)
  assert.deepEqual(list.numbers.find(item => item.kind === 'expand'), { no: 9, kind: 'expand', target: news.key })
  const all = buildCategoryView(model, meta, { path: [news.key], expanded: { [news.key]: true } })
  assert.equal(all.articles.length, news.count)
  assert.equal(all.more, null)
  const services = buildCategoryView(model, meta, { path: ['shortcuts'] })
  assert.equal(services.carousel.length, PAGE_SIZE)
  assert.deepEqual(services.nextPage, { label: `다음 ${meta.shortcuts.length - PAGE_SIZE}개 보기`, no: 9 })
  const second = buildCategoryView(model, meta, { path: ['shortcuts'], pages: { shortcuts: 1 } })
  assert.equal(second.carousel[0].id, meta.shortcuts[PAGE_SIZE])
  assert.equal(second.nextPage.label, '처음 8개로')
  assert.ok(services.chips.every(chip => chip.key !== 'shortcuts'))
  sequential(services)
})

test('T-27 많은 서비스는 낱말 사전으로 하위 묶음, 안 걸리는 것이 많으면 그대로', () => {
  const make = labels => {
    const actions = labels.map((label, i) => ({ id: `s${i}`, no: i + 1, kind: 'link', label }))
    return [{ title: '포털', actions, blocks: [], inputs: [], nav: [] },
      { host: 'example.test', dialog: { blockIds: [], actionIds: [] }, hidden: {},
        sections: [{ title: '자주 찾는 서비스', role: 'other', actionIds: actions.map(a => a.id) }] }]
  }
  const civil = ['주민등록등본', '건축물대장', '토지대장', '납세증명', '가족관계증명서', '전입신고', '여권 재발급',
    '사업자등록 신청', '지방세 납부', '국세 환급', '인감증명서', '자동차등록원부']
  const view = buildCategoryView(...make(civil))
  const card = view.cards.find(item => item.title === '자주 찾는 서비스')
  assert.equal(card.kind, 'groups')
  assert.deepEqual(card.groups.map(group => group.title).slice(0, 3), ['증명서 발급', '신청하기', '세금'])
  const sub = buildCategoryView(...make(civil), { path: [card.key, `${card.key}/증명서 발급`] })
  assert.deepEqual(sub.crumbs, ['자주 찾는 서비스', '증명서 발급'])
  assert.ok(sub.carousel.every(item => wordGroup(item.title) === '증명서 발급'))
  const plain = buildCategoryView(...make(Array.from({ length: 12 }, (_, i) => `메뉴 ${i + 1}`)))
  assert.equal(plain.cards.find(item => item.title === '자주 찾는 서비스').kind, 'items')
})

test('T-27 알림이 떠 있거나 고를 것이 없으면 카테고리 화면을 쓰지 않는다', async t => {
  const { model, meta } = await collectPage({ doc: await loadFixture(t, 'public') })
  assert.ok(meta.dialog.actionIds.length || meta.dialog.blockIds.length)
  assert.equal(buildCategoryView(model, meta), null)
  const empty = { title: '', actions: [], blocks: [], inputs: [], nav: [] }
  assert.equal(buildCategoryView(empty, { dialog: { actionIds: [], blockIds: [] }, sections: [], hidden: {} }), null)
})

test('목록 수집: 큰 상자 안 여러 구역은 가까운 제목으로 나누고 같은 제목 목록은 뺀다', async t => {
  const { model, meta } = await collectPage({ doc: await loadFixture(t, 'easy-widgets-nested') })
  const lists = meta.widgets.filter(widget => widget.kind === 'list')
  assert.deepEqual(lists.map(widget => widget.title), ['오늘의 소식', '쇼핑'])
  assert.deepEqual(lists[0].tabIds.map(id => meta.labels[id] || model.actions.find(action => action.id === id).label),
    ['뉴스', '스포츠', '연예'])
  assert.equal(lists[0].pager.total, 9)
})

test('목록 수집: 사진 기사 2개 + 글자 기사 + 옆 스코어보드가 있어도 오늘의 소식 11개', async t => {
  const { meta } = await collectPage({ doc: await loadFixture(t, 'easy-widgets-sports') })
  assert.equal(meta.widgets.find(widget => widget.title === '오늘의 소식').items.length, 11)
})
