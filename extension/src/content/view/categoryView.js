import { buildEasyView } from './easyView.js'
import { toServerTopic } from '../collect/topic.js'
import { wordGroup, etcName } from './categoryWords.js'

// T-27: 모든 사이트를 처음에는 카테고리로 보여 주고, 하나를 고르면 그 카테고리 내용을 보여 준다.
// 고를 것(카테고리·서비스·버튼)은 캐러셀, 읽을 것(기사)은 목록. 분류는 수집 결과만 쓰는 규칙으로 한다.

export const FIRST_LIMIT = 6 // 첫 화면 카테고리 카드 수 (나머지는 "더 보기" 카드)
export const PAGE_SIZE = 8 // 캐러셀 한 묶음 카드 수 (9번은 "다음 8개")
const SPLIT_AT = 10 // 이 개수 이상이면 낱말 사전으로 하위 묶음을 만들어 본다

const roleNames = {
  headline: '뉴스', directory: '언론사·목록', feed: '읽을거리', product: '쇼핑', guide: '생활 가이드', account: '내 계정',
}
// 구역 제목으로 쓰기에는 뜻이 없는 이름
const genericTitles = new Set(['', '바로 가기', '분류', '기사', '목록'])
const isLong = label => Array.from(label ?? '').length >= 15
const isVideoTitle = title => /재생시간|(?:^|\s)\d{1,2}:\d{2}(?:\s|$)/.test(title ?? '')

export function buildCategoryView(model, meta, {
  interests = null, recommendations = [], path = [], pages = {}, expanded = {},
} = {}) {
  if (!model || !meta) return null
  // 알림이 떠 있는 동안에는 기존 알림 우선 화면을 쓴다.
  if (meta.dialog?.actionIds?.length || meta.dialog?.blockIds?.length) return null
  const easy = buildEasyView(model, meta)
  const all = [...model.actions, ...model.nav.map(item => ({ ...item, kind: 'link' }))]
  const actions = new Map(all.map(action => [action.id, {
    id: action.id, label: meta.labels?.[action.id] || action.label, icon: meta.icons?.[action.id] ?? null,
    kind: action.kind,
  }]))
  const sections = meta.sections ?? []
  const widgets = meta.widgets ?? []
  const sectionIndex = id => {
    const index = sections.findIndex(section => section.actionIds.includes(id))
    return index < 0 ? sections.length : index
  }
  const searchSubmit = model.inputs.find(input => input.id === easy.search?.id)?.submit_id
  const used = new Set([searchSubmit, ...(meta.dialog?.actionIds ?? [])])
  const categories = []
  const add = category => {
    const items = category.items.filter(item => item && !used.has(item.id))
    if (!items.length && !category.needsOpen && !category.blocks && !category.inputs) return null
    for (const item of items) used.add(item.id)
    const made = { tag: '', topic: null, image: null, ...category, items }
    categories.push(made)
    return made
  }
  const fromIds = ids => ids.filter(id => actions.has(id)).map(id => actions.get(id))
  const fromWidget = widget => widget.items.map(item => ({
    id: item.id, label: item.title, image: item.image ?? null, source: item.source ?? '', icon: null,
  }))

  // 정보 카드(날씨·증시·순위)는 카테고리가 아니라 번호 없는 보기 전용 카드
  const info = []
  for (const kind of ['weather', 'stock', 'rank']) {
    const widget = widgets.find(item => item.kind === kind)
    if (widget) info.push(kind === 'stock' ? { ...widget, stock: widget.stock.slice(0, 3) } : { ...widget, next: null })
  }
  const infoIds = new Set(sections.filter(section => section.role === 'info').flatMap(section => section.actionIds))
  for (const widget of info) {
    const section = sections.find(item => item.actionIds.includes(widget.key) || item.actionIds.includes(widget.sectionKey))
    for (const id of section?.actionIds ?? [widget.key]) infoIds.add(id)
  }

  // 1. 바로가기 줄
  const accountIds = (meta.accounts ?? []).filter(id => actions.has(id))
  const shortcutIds = (meta.shortcuts ?? []).filter(id => actions.has(id) && !accountIds.includes(id))
  if (shortcutIds.length) {
    add({ key: 'shortcuts', title: '서비스 바로가기', tag: '바로가기', kind: 'items', order: sectionIndex(shortcutIds[0]),
      items: fromIds(shortcutIds) })
  }

  // 2. 탭 묶음: 탭 하나 = 카테고리 하나. 고른 탭만 내용이 있고, 나머지는 눌러서 불러온다.
  const selectedTabs = new Set(meta.selectedTabs ?? [])
  const tabSources = [
    ...widgets.filter(widget => widget.kind === 'list' && widget.tabIds?.length >= 2)
      .map(widget => ({ tabIds: widget.tabIds, items: fromWidget(widget), kind: 'articles', topic: widget.topic,
        image: widget.items.find(item => item.image)?.image ?? null, order: sectionIndex(widget.items[0]?.id ?? widget.key) })),
    ...sections.filter(section => section.tabIds?.length >= 2 && !section.tabIds.every(id => used.has(id)))
      .map(section => ({ tabIds: section.tabIds, kind: section.kind === 'articles' ? 'articles' : 'items', topic: section.topic,
        items: fromIds(section.actionIds.filter(id => !section.tabIds.includes(id))), order: sectionIndex(section.actionIds[0]) })),
  ]
  for (const source of tabSources) {
    const tabs = source.tabIds.filter(id => actions.has(id) && !used.has(id))
    if (tabs.length < 2) continue
    const current = tabs.find(id => selectedTabs.has(id)) ?? tabs[0]
    for (const [index, id] of tabs.entries()) {
      const tab = actions.get(id)
      const items = id === current ? source.items.filter(item => !infoIds.has(item.id)) : []
      used.add(id)
      // 같은 이름 버튼을 구별하려고 붙인 "구역 · " 접두어는 탭 이름에서 뺀다.
      add({ key: `tab:${id}`, title: tab.label.split(' · ').at(-1).replace(/\s*\(\d+번째\)$/, ''), tag: '탭', kind: source.kind, topic: id === current ? source.topic : null,
        image: id === current ? source.image : null, order: source.order + index / 100,
        tabId: id, needsOpen: id !== current, items })
    }
  }

  // 3. 남은 목록 위젯(탭 없는 기사·상품·피드)
  for (const widget of widgets.filter(item => item.kind === 'list')) {
    const items = fromWidget(widget).filter(item => !infoIds.has(item.id))
    if (items.length < 2) continue
    const title = !genericTitles.has(widget.title ?? '') ? widget.title
      : isVideoTitle(items[0].label) ? '동영상' : roleNames[widget.role] || '읽을거리'
    add({ key: `list:${widget.key}`, title, tag: tagFor(widget.role), topic: widget.topic,
      kind: ['product', 'directory'].includes(widget.role) || !items.some(item => isLong(item.label)) ? 'items' : 'articles',
      image: widget.items.find(item => item.image)?.image ?? null, order: sectionIndex(items[0].id), items })
  }

  // 4. 구역: 제목 하나 = 카테고리 하나(같은 이름은 합친다)
  for (const [index, section] of sections.entries()) {
    if (section.role === 'info' || section.role === 'account') continue
    const items = fromIds(section.actionIds).filter(item => !infoIds.has(item.id) && !accountIds.includes(item.id))
      .filter(item => !used.has(item.id))
    if (!items.length) continue
    const name = section.displayTitle || section.title || ''
    const title = !genericTitles.has(name) ? name
      : roleNames[section.role] || (items.some(item => isLong(item.label)) ? '뉴스' : '')
    // 고를 것(안내·상품·목록판)은 캐러셀, 기사 제목은 목록
    const kind = ['guide', 'product', 'directory'].includes(section.role) ? 'items'
      : section.kind === 'articles' || section.role === 'headline'
        || items.filter(item => isLong(item.label)).length * 2 > items.length ? 'articles' : 'items'
    const same = title && categories.find(category => category.title === title && !category.needsOpen && !category.tabId)
    if (same) {
      for (const item of items) used.add(item.id)
      same.items.push(...items)
      if (same.kind !== kind && kind === 'articles') same.kind = 'articles'
      continue
    }
    add({ key: `section:${section.actionIds[0]}`, title, tag: tagFor(section.role), topic: section.topic ?? null,
      kind, order: index, items })
  }

  // 5. 페이지 글·입력칸·사이트 메뉴·내 계정
  // 글이 많은 페이지(기사·안내문)는 글을 맨 앞에, 아니면 뒤쪽에
  const blockText = (easy.blocks ?? []).map(block => block.text || block.items?.join(' ') || '').join('')
  const readingPage = Array.from(blockText).length >= 600 || ((easy.blocks?.length ?? 0) >= 3 && model.actions.length <= 6)
  if (easy.blocks?.length) add({ key: 'blocks', title: '페이지 글', tag: '글', kind: 'blocks', order: readingPage ? -1 : sections.length + 1, items: [], blocks: easy.blocks })
  const inputs = (easy.inputs ?? []).filter(input => input.id !== easy.search?.id)
  if (inputs.length) add({ key: 'inputs', title: '입력칸', tag: '입력', kind: 'inputs', order: sections.length + 2, items: [], inputs })
  const navIds = model.nav.map(item => item.id).filter(id => !used.has(id) && !accountIds.includes(id))
  if (navIds.length) add({ key: 'nav', title: '사이트 메뉴', tag: '메뉴', kind: 'items', order: sections.length + 3, items: fromIds(navIds) })
  if (accountIds.length) add({ key: 'accounts', title: '내 계정', tag: '계정', kind: 'items', order: sections.length + 4, items: fromIds(accountIds) })

  // 6. 작은 카테고리 합치기: 1~2개뿐이면 같은 주제 카테고리로, 없으면 "그 밖의 것"으로
  const fixed = category => category.needsOpen || category.tabId || ['shortcuts', 'accounts', 'blocks', 'inputs', 'nav'].includes(category.key)
  const small = categories.filter(category => !fixed(category) && category.items.length <= 2)
  for (const category of small) {
    const home = categories.find(other => other !== category && !small.includes(other) && !other.needsOpen
      && ((category.topic && other.topic === category.topic) || (category.title && other.title === category.title)))
    const target = home ?? categories.find(other => other.key === 'etc')
      ?? (() => {
        const etc = { key: 'etc', title: etcName, tag: '모음', kind: 'items', topic: null, image: null, order: sections.length, items: [] }
        categories.push(etc)
        return etc
      })()
    target.items.push(...category.items)
    categories.splice(categories.indexOf(category), 1)
  }
  for (const category of categories) {
    if (!category.title) category.title = category.items[0]?.label.slice(0, 12) || etcName
  }

  // 7. 큰 카테고리는 낱말 사전으로 하위 묶음을 만든다(안 걸리는 것이 절반을 넘으면 나누지 않는다).
  for (const category of categories.filter(item => item.kind === 'items' && item.items.length >= SPLIT_AT)) {
    const groups = new Map()
    for (const item of category.items) {
      const name = wordGroup(item.label) ?? etcName
      if (!groups.has(name)) groups.set(name, [])
      groups.get(name).push(item)
    }
    const unmatched = groups.get(etcName)?.length ?? 0
    const real = [...groups.keys()].filter(name => name !== etcName)
    if (unmatched * 2 > category.items.length || !real.length) continue
    // 1개뿐인 묶음은 "그 밖의 것"으로 보내고, 큰 묶음부터 앞에, "그 밖의 것"은 맨 뒤에
    for (const [name, items] of [...groups]) {
      if (name === etcName || items.length > 1) continue
      groups.delete(name)
      if (!groups.has(etcName)) groups.set(etcName, [])
      groups.get(etcName).push(...items)
    }
    // 사전 묶음이 하나뿐이어도 3개 이상이고 "그 밖의 것"이 따로 있으면 나눈다(예: 증명서 발급 + 그 밖의 것).
    const named = [...groups.keys()].filter(name => name !== etcName)
    if (!named.length || groups.size < 2 || (named.length === 1 && groups.get(named[0]).length < 3)) continue
    category.kind = 'groups'
    category.groups = [...groups.entries()]
      .sort(([a, x], [b, y]) => Number(a === etcName) - Number(b === etcName) || y.length - x.length)
      .map(([name, items]) => ({ key: `${category.key}/${name}`, title: name, tag: '묶음', kind: 'items', items, image: null }))
  }

  // 8. 순서: 원래 화면 위쪽 → 관심사·★ 추천을 앞으로 → 내 계정·공지·그 밖의 것은 뒤로
  const topics = Array.isArray(interests?.topics) ? interests.topics.map(toServerTopic).filter(Boolean) : []
  const recommended = new Set(recommendations.map(item => item.id))
  const boost = category => (category.topic && topics.includes(toServerTopic(category.topic)) ? 1 : 0)
    + (category.items.some(item => recommended.has(item.id)) ? 1 : 0)
  const late = category => ['accounts', 'etc', 'nav'].includes(category.key) || /공지|알림/.test(category.title)
    || category.kind === 'inputs' || (category.kind === 'blocks' && !readingPage) ? 1 : 0
  categories.sort((a, b) => late(a) - late(b) || boost(b) - boost(a) || a.order - b.order)
  for (const category of categories) finish(category, recommended)
  if (!categories.length && !easy.search) return null

  const top = categories.length > FIRST_LIMIT + 1 ? categories.slice(0, FIRST_LIMIT) : categories
  const rest = categories.slice(top.length)
  const cards = [...top]
  if (rest.length) {
    cards.push(finish({ key: 'more', title: '더 보기', tag: '모음', kind: 'groups', groups: rest, items: [], image: null,
      order: 999 }, recommended))
  }

  // 화면 고르기: path = [] 처음 / [카테고리] / [카테고리, 하위 묶음]
  const numbers = []
  let next = 1
  const numbered = (item, kind, target = item.id) => {
    const no = next++
    numbers.push({ no, kind, target })
    return { ...item, no }
  }
  const findPath = () => {
    let list = cards
    const trail = []
    for (const key of path) {
      const found = list.find(item => item.key === key)
      if (!found) return null
      trail.push(found)
      list = found.groups ?? []
    }
    return trail
  }
  const trail = path.length ? findPath() : []
  const common = { header: easy.header, hidden: easy.home.hiddenNote, interestBar: interests ? { mode: interests.mode, topics } : { mode: null } }
  if (!trail || !trail.length) {
    const search = easy.search ? { ...easy.search, submitNo: numbered({ id: easy.search.id }, 'search').no } : null
    const shown = cards.map(card => numbered(card, 'card', card.key))
    return { ...common, screen: 'categories', path: [], search, summary: easy.summary, cards: shown, info, numbers }
  }

  const current = trail.at(-1)
  numbers.push({ no: 0, kind: 'back', target: 'back' })
  const chips = cards.filter(card => card.key !== trail[0].key).map(card => ({ key: card.key, title: card.title }))
  const base = { ...common, screen: 'category', path: trail.map(item => item.key),
    crumbs: trail.map(item => item.title), chips, current: { ...current, items: [], groups: [] } }
  if (current.needsOpen && !current.items.length) {
    return { ...base, loading: true, numbers }
  }
  if (current.kind === 'blocks' || current.kind === 'inputs') {
    return { ...base, blocks: current.blocks ?? null, inputs: current.inputs ?? null, numbers }
  }
  if (current.kind === 'articles') {
    const open = Boolean(expanded[current.key])
    const shown = (open ? current.items : current.items.slice(0, PAGE_SIZE)).map(item => numbered(item, 'action'))
    const hiddenCount = current.items.length - shown.length
    const more = hiddenCount ? numbered({ label: `${hiddenCount}개 더 보기` }, 'expand', current.key) : null
    return { ...base, articles: shown, more, numbers }
  }
  // 고를 것은 캐러셀: 한 묶음 8장, 9번은 다음 묶음
  const list = current.kind === 'groups' ? current.groups : current.items
  const pageCount = Math.max(1, Math.ceil(list.length / PAGE_SIZE))
  const page = Math.min(pages[current.key] ?? 0, pageCount - 1)
  const slice = list.slice(page * PAGE_SIZE, page * PAGE_SIZE + PAGE_SIZE)
  const carousel = slice.map(item => current.kind === 'groups'
    ? numbered(item, 'card', item.key)
    : numbered({ ...item, key: item.id, title: item.label, tag: '', desc: item.source || '',
      recommended: recommended.has(item.id) }, 'action'))
  const nextPage = pageCount > 1
    ? numbered({ label: page + 1 < pageCount ? `다음 ${Math.min(PAGE_SIZE, list.length - (page + 1) * PAGE_SIZE)}개 보기` : '처음 8개로' }, 'page', current.key)
    : null
  return { ...base, carousel, carouselKind: current.kind === 'groups' ? 'groups' : 'items', total: list.length,
    range: [page * PAGE_SIZE + 1, page * PAGE_SIZE + slice.length], nextPage, pageCount, page, numbers }
}

function tagFor(role) {
  return { headline: '기사', product: '상품', feed: '읽을거리', directory: '목록', guide: '안내' }[role] ?? '구역'
}

// 카드에 보일 설명·개수·대표 그림을 채운다.
function finish(category, recommended) {
  const children = category.groups ?? []
  const items = category.items
  category.count = category.blocks ? category.blocks.length : category.inputs ? category.inputs.length : children.length ? children.reduce((sum, group) => sum + (group.count ?? group.items.length), 0) : items.length
  category.desc = category.blocks ? (category.blocks[0]?.text || '').slice(0, 40)
    : children.length ? children.slice(0, 3).map(group => group.title).join(' · ')
    : items.slice(0, 3).map(item => item.label).join(' · ')
  category.image ??= items.find(item => item.image)?.image ?? null
  category.icon = items.find(item => item.icon)?.icon ?? null
  category.recommended = items.some(item => recommended.has(item.id))
  for (const group of children) finish(group, recommended)
  return category
}
