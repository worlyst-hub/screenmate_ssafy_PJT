import { buildEasyView, duplicateSearchIds, withoutTitle } from './easyView.js'
import { majorityType } from '../collect/kinds.js'
import { topicNames, toServerTopic } from '../collect/topic.js'

// 수집된 상태 문구만 그림으로 바꾼다. 지역명이나 새 날씨 정보는 만들지 않는다.
export function weatherIcon(state = '') {
  if (/눈|설/.test(state)) return '❄'
  if (/천둥|번개/.test(state)) return '⛈'
  if (/비|소나기/.test(state)) return '🌧'
  if (/흐림|구름|안개/.test(state)) return '☁'
  if (/맑음|쾌청/.test(state)) return '☀'
  return '🌡'
}

export function dustSegments(text = '') {
  const parts = []
  const pattern = /(초미세먼지|미세먼지)\s*[:：]?\s*(매우\s*나쁨|나쁨|보통|좋음)/g
  const levels = { 좋음: 'good', 보통: 'normal', 나쁨: 'bad', 매우나쁨: 'very-bad' }
  let end = 0
  for (const match of text.matchAll(pattern)) {
    if (match.index > end) parts.push({ text: text.slice(end, match.index), level: '' })
    parts.push({ text: match[0], level: levels[match[2].replace(/\s/g, '')] })
    end = match.index + match[0].length
  }
  if (end < text.length) parts.push({ text: text.slice(end), level: '' })
  return parts
}

// 역할별 기본 카드 이름 (구역 제목이 없을 때)
const roleNames = { headline: '뉴스 더 보기', directory: '언론사·목록', feed: '읽을거리', product: '쇼핑', guide: '안내' }
const MAIN_LIMIT = 8

// 이유 종류가 있는 응답은 종류를 우선하고, 구형 서버만 표시 문구로 판정한다.
export function isDefaultRecommendation(item) {
  const kind = item.reason_type ?? item.reason_kind ?? item.reasonType
  return kind != null ? ['structure', 'default'].includes(kind)
    : item.reason?.trim() === '화면 위쪽의 주요 버튼이에요'
}
// 같은 이름 링크를 구별하려고 수집기가 붙인 꼬리(" (2번째)")는 화면에 보이지 않는다.
const plainLabel = label => (label ?? '').replace(/\s*\(\d+번째\)$/, '')

// 기사 DOM이 바뀌어도 탭 묶음이 같으면 열어 둔 더 보기 카드를 유지한다.
export const widgetCardKey = widget => widget.tabIds?.length
  ? `widget:tabs:${[...widget.tabIds].sort().join('|')}` : `widget:${widget.key}`

// 관련 검색어·분야별 검색어·검색 종류처럼 짧은 낱말만 모인 묶음
const isMinorResult = (widget, length = 8) => /검색어|^검색$|다른\s*결과|사이트맵|트렌드/.test(widget.title)
  || widget.items.reduce((sum, item) => sum + Array.from(item.title).length, 0) < widget.items.length * length
const resultLists = meta => (meta.results?.groups ?? []).map(group => ({ key: group.items[0].id, kind: 'list',
  role: group.type === 'product' ? 'product' : 'headline', title: group.title === '검색' ? '검색 종류' : group.title,
  untitled: group.untitled, topic: null, tabIds: [], pager: null, items: group.items }))

// 포털 첫 화면: 검색 → 자주 쓰는 서비스 4개 → 주요 목록 8개 → (오른쪽 정보 카드) → 더 보기.
// 번호는 위에서 아래 순서로 이어 붙인다.
export function buildWidgetView(model, sourceMeta, { interests = null, expanded = {}, recommendations = [], selectedTabs = {}, rankLimit = 5 } = {}) {
  const results = resultLists(sourceMeta)
  const searching = results.length > 0
  const meta = searching ? { ...sourceMeta, widgets: [...results,
    ...(sourceMeta.widgets ?? []).filter(widget => widget.kind === 'rank')] } : sourceMeta
  const allLists = (meta.widgets ?? []).filter(widget => widget.kind === 'list')
  const lists = allLists.filter(widget => widget.items.length >= 3)
  if (!lists.length) return null
  // 알림이 떠 있는 동안에는 기존 알림 우선 화면을 유지한다.
  if (meta.dialog?.actionIds.length || meta.dialog?.blockIds.length) return null
  const easy = buildEasyView(model, meta)
  const searchIds = duplicateSearchIds(model, meta, easy.home.search)
  const topics = Array.isArray(interests?.topics) ? interests.topics.map(toServerTopic).filter(Boolean) : []
  const labels = topics.map(topic => topicNames[topic])
  const isInterested = tab => topics.includes(toServerTopic(tab.topic)) || labels.includes(tab.label)
    || (topics.includes('finance') && /^(경제|증권|금융)$/.test(tab.label))
  const actions = new Map([...model.actions, ...model.nav].map(action => [action.id, {
    ...action, label: meta.labels?.[action.id] || action.label, icon: meta.icons?.[action.id],
    selected: meta.selectedTabs?.includes(action.id) ?? false,
  }]))
  const byTop = items => [...items].sort((a, b) => (a.top ?? 0) - (b.top ?? 0))
  // 날씨·증시 값 링크가 대부분인 목록(예: 코스피·코스닥 그래프)은 오른쪽 정보 카드로 보이므로 주요 목록에서 뺀다.
  const infoIds = new Set((meta.sections ?? []).filter(section => section.role === 'info').flatMap(section => section.actionIds))
  const isInfoList = widget => widget.items.filter(item => infoIds.has(item.id)).length * 2 >= widget.items.length
  // 주요 목록: 관심 주제와 맞는 목록 → 기사 제목 목록(headline) → 언론사 로고판·피드·상품이 아닌 목록 → 아무 목록
  const interested = lists.filter(widget => widget.role !== 'directory' && !isInfoList(widget)
    && (isInterested({ topic: widget.topic, label: widget.title })
      || widget.tabIds?.some(id => isInterested(actions.get(id) ?? {}))))
  const headlines = lists.filter(widget => widget.role === 'headline' && !isInfoList(widget))
  const plain = lists.filter(widget => !['directory', 'feed', 'product'].includes(widget.role) && !isInfoList(widget))
  // 재생시간이 붙은 동영상 목록은 기사 제목 목록보다 뒤로 미룬다.
  const isVideo = widget => widget.items.some(item => item.type ? item.type === 'video' && majorityType(widget.items) === 'video' : /재생시간|(?:^|\s)\d{1,2}:\d{2}(?:\s|$)/.test(item.title))
  const listTitle = widget => {
    if (widget.title && !['기사', '목록'].includes(widget.title)) return widget.title
    if (isVideo(widget)) return '동영상'
    return ['product', 'feed'].includes(widget.role) ? roleNames[widget.role] : widget.title
  }
  const articles = items => [...byTop(items.filter(widget => !isVideo(widget))), ...byTop(items.filter(isVideo))]
  // 탭 묶음(예: 오늘의 소식 뉴스·스포츠·연예)은 연 순간 어느 탭이든 항상 주요 목록이다. 관심사는 탭 순서만 정한다.
  // 기사 목록이었던 같은 탭 묶음은 피드 패널에서도 유지한다. 상품·목록판은 계속 제외한다.
  const wasHeadline = widget => (meta.headlineTabGroups ?? []).some(ids => ids.length === widget.tabIds?.length
    && ids.every(id => widget.tabIds.includes(id)))
  const tabbedLists = lists.filter(widget => widget.tabIds?.length >= 2 && !isInfoList(widget)
    && !['directory', 'product'].includes(widget.role) && (widget.role !== 'feed' || wasHeadline(widget)))
  const tabbed = byTop(tabbedLists.filter(widget => widget.role === 'headline' || wasHeadline(widget)))[0] ?? byTop(tabbedLists)[0]
  // 검색 화면은 원래 페이지 순서에서 상품·짧은 낱말 묶음이 아닌 첫 구역을 앞에 둔다.
  const firstResult = searching && (lists.find(widget => widget.role !== 'product' && !widget.untitled && !isMinorResult(widget, 10))
    ?? lists.find(widget => widget.role !== 'product' && !isMinorResult(widget, 10))
    ?? lists.find(widget => !isMinorResult(widget)) ?? lists[0])
  let picked = (firstResult || null) ?? tabbed ?? interested[0] ?? articles(headlines)[0] ?? articles(plain)[0] ?? byTop(lists)[0]
  // 기사 목록 위젯이 없고(동영상·상품뿐) 기사 제목 구역(headline)이 있으면, 같은 이름 구역의 긴 제목 링크를 모아 쓴다.
  if (!searching && !tabbed && !interested.length && (isVideo(picked) || !['headline', undefined].includes(picked.role))) {
    const listed = new Set(lists.flatMap(widget => widget.items.map(item => item.id)))
    const isStory = id => !listed.has(id) && !infoIds.has(id) && Array.from(actions.get(id)?.label ?? '').length >= 15
    const first = (meta.sections ?? []).find(section => section.role === 'headline'
      && section.actionIds.filter(isStory).length >= 2)
    const stories = first ? (meta.sections ?? []).filter(section => section.title === first.title)
      .flatMap(section => section.actionIds).filter(isStory) : []
    if (stories.length >= 3) {
      picked = { key: stories[0], kind: 'list', role: 'headline', title: first.title, topic: first.topic ?? null,
        tabIds: [], items: stories.map(id => ({ id, title: actions.get(id).label })) }
      lists.push(picked)
    }
  }
  const mainTabs = (picked.tabIds ?? []).filter(id => actions.has(id)).map(id => {
    const tab = { ...actions.get(id), label: plainLabel(withoutTitle(actions.get(id).label, picked.title)) }
    return { ...tab, interested: isInterested(tab) }
  })
    .sort((a, b) => Number(b.interested) - Number(a.interested))
  const initialTab = mainTabs.find(tab => tab.selected)?.id
  const preferredTab = mainTabs.find(tab => tab.interested)?.id ?? initialTab
  const activeTab = selectedTabs[picked.key] ?? (picked.tabIds?.includes(meta.preferredTab) ? meta.preferredTab : null)
    ?? (Object.hasOwn(meta.tabItems ?? {}, preferredTab) ? preferredTab : initialTab)
  const mainWidget = { ...picked, title: listTitle(picked) || (picked.items.some(item => item.type && item.type !== 'article') ? '목록' : '오늘의 뉴스'), tabIds: picked.tabIds ?? [],
    items: (meta.tabItems?.[activeTab] ?? picked.items).filter(item => !searchIds.has(item.id)) }

  const numbers = []
  const numbered = (item, kind = 'action', target = item.id) => {
    const no = numbers.length + 1
    numbers.push({ no, kind, target })
    return { ...item, no }
  }
  const search = easy.home.search ? { ...easy.home.search,
    submitNo: numbered({ id: easy.home.search.id }, 'search').no } : null

  // 자주 쓰는 서비스 4칸. ★ 추천이 있으면 그 칸에 표시하거나 마지막 칸을 추천으로 바꾼다.
  const accountIds = new Set((meta.accounts ?? []).filter(id => actions.has(id)))
  const shortcutIds = (meta.shortcuts ?? []).filter(id => actions.has(id) && !accountIds.has(id) && !searchIds.has(id))
  let tiles = shortcutIds.slice(0, 4).map(id => ({ ...actions.get(id) }))
  // 이용 기록이 아닌 기본 추천("화면 위쪽의 주요 버튼")은 ★ 칸으로 만들지 않는다.
  const pick = recommendations.find(item => actions.has(item.id) && !accountIds.has(item.id) && !searchIds.has(item.id) && !isDefaultRecommendation(item))
  if (pick) {
    const resultName = results.flatMap(widget => widget.items).find(item => item.id === pick.id)?.title
    const tile = { ...actions.get(pick.id), ...(resultName ? { label: resultName } : {}), recommended: true, reason: pick.reason || '' }
    const index = tiles.findIndex(item => item.id === pick.id)
    if (index >= 0) tiles[index] = tile
    else tiles = [...tiles.slice(0, 3), tile]
  }
  const shortcuts = tiles.map(item => numbered(item))

  const room = MAIN_LIMIT
  const main = [{ ...mainWidget, tabs: mainTabs.map(tab => ({ ...tab, selected: tab.id === activeTab })), items: mainWidget.items.slice(0, room).map(item => numbered(item)),
    hiddenCount: Math.max(0, mainWidget.items.length - room), more: null, pager: null }]

  // 오른쪽 정보 카드: 날씨·증시는 보기 전용, 실시간 순위 줄은 눌러서 연다(번호는 주요 목록 다음).
  // 순위 줄 수는 화면이 잰 오른쪽 칸 높이(rankLimit)에 맞춘다.
  const side = []
  for (const kind of ['weather', 'stock', 'rank']) {
    const widget = (meta.widgets ?? []).find(item => item.kind === kind)
    if (!widget) continue
    if (kind === 'stock') side.push({ ...widget, stock: widget.stock.slice(0, 3) })
    else if (kind === 'rank') {
      const lines = (widget.rank.items?.length ? widget.rank.items : [{ ...widget.rank, id: widget.key }])
        .slice(0, Math.max(1, Math.min(10, rankLimit)))
        .map(line => {
          const target = line.id || (line.href ? `rank:${line.no}` : null)
          return target ? { ...line, target, actionNo: numbered({ id: target }).no } : line
        })
      side.push({ ...widget, next: null, lines, total: widget.rank.items?.length || 1 })
    } else side.push({ ...widget, next: null })
  }
  // 내 계정: 로그인·회원가입(로그인했으면 로그아웃·내 정보) 두 개를 오른쪽 칸에 바로 둔다. 나머지는 더 보기의 "내 계정".
  const accountRank = action => /로그인|로그아웃|log\s*(?:in|out)|sign\s*in/i.test(action.label) ? 0
    : /회원\s*가입|가입하기|sign\s*up|내\s*정보|마이/i.test(action.label) ? 1 : 2
  const sideAccounts = [...accountIds].map(id => actions.get(id))
    .sort((a, b) => accountRank(a) - accountRank(b)).slice(0, 2).map(action => numbered(action))

  // "더 보기" 안 카드
  const asAction = item => ({ id: item.id, label: item.title, href: item.href, icon: null, type: item.type, duration: item.duration, price: item.price })
  const group = (key, list, kind = 'buttons') => ({ key, kind, actions: list, tabs: [] })
  const card = (key, title, groups, info = []) => {
    const all = groups.flatMap(item => item.actions)
    return { key, title, count: all.length || info.length, preview: all.slice(0, 3).map(item => item.label).join(' · ')
      || info.map(item => item.lines.join(' ')).join(' '), tabs: [], groups, info, hiddenCount: 0, next: null }
  }
  const extraCategories = []
  const restShortcuts = shortcutIds.filter(id => !tiles.some(item => item.id === id)).map(id => actions.get(id))
  if (restShortcuts.length) extraCategories.push(card('widget:shortcuts', '다른 서비스', [group('shortcuts', restShortcuts)]))
  const allTabItems = mainTabs.flatMap(tab => meta.tabItems?.[tab.id] ?? [])
  const mainItems = allTabItems.length ? allTabItems : mainWidget.items
  extraCategories.push({ ...card(`widget:${mainWidget.key}`, mainWidget.title ? `${mainWidget.title} 더 보기` : '뉴스 더 보기',
    [...(mainTabs.length ? [group('tabs', mainTabs)] : []), group('items', mainItems.map(asAction), 'articles')]), topic: mainWidget.topic })
  const sideIds = new Set((meta.sections ?? []).filter(section => side.some(widget => section.actionIds.includes(widget.key)
    || section.actionIds.includes(widget.sectionKey))).flatMap(section => section.actionIds))
  const sameSide = widget => side.some(item => item.key === widget.key || item.sectionKey && item.sectionKey === widget.sectionKey)
    || sideIds.has(widget.key) || sideIds.has(widget.sectionKey)
  for (const widget of allLists.filter(item => item.key !== mainWidget.key && !isInfoList(item) && !sameSide(item))) {
    const title = listTitle(widget) || roleNames[widget.role] || '목록'
    const key = widgetCardKey(widget)
    const tabIds = (widget.tabIds ?? []).filter(id => actions.has(id))
    const active = selectedTabs[key] ?? tabIds.find(id => actions.get(id).selected)
    const items = meta.tabItems?.[active] ?? widget.items
    extraCategories.push({ ...card(key, title,
      [group('items', items.map(asAction), ['headline', 'product', 'feed'].includes(widget.role) ? 'articles' : 'buttons')]),
      tabs: tabIds.map(id => ({ ...actions.get(id), label: plainLabel(actions.get(id).label), selected: id === active })),
      topic: widget.topic })
  }
  const accounts = [...accountIds].filter(id => !sideAccounts.some(item => item.id === id)).map(id => actions.get(id))
  if (accounts.length) extraCategories.push(card('widget:accounts', '내 계정', [group('accounts', accounts)]))
  for (const widget of (meta.widgets ?? []).filter(item => item.kind === 'info' && !sameSide(item))) {
    extraCategories.push(card(`widget:${widget.key}`, widget.title || '정보', [], [{ title: widget.title, lines: [widget.text] }]))
  }
  // 같은 순위가 페이지에 두 번(접은 줄·펼친 상자) 있으면 주소가 달라 번호와 글자로 비교한다.
  const rankLines = side.filter(widget => widget.kind === 'rank').flatMap(widget => widget.lines)
  const shown = kind => side.some(widget => widget.kind === kind)
  const used = new Set([...shortcutIds, ...(searching ? meta.results.skippedIds : []),
    // 오른쪽 칸에 이미 나온 순위 줄과 날씨·증시 값은 더 보기에서 되풀이하지 않는다.
    ...[...actions.values()].filter(action => rankLines.some(line => line.id === action.id
      || action.label.startsWith(`${line.no} ${line.text}`))).map(action => action.id),
    ...(shown('weather') || shown('stock') ? infoIds : []), ...tiles.map(item => item.id), ...accountIds,
    ...allLists.flatMap(widget => [...widget.items.map(item => item.id), ...(widget.tabIds ?? [])]),
    // 오른쪽 정보 카드(날씨·증시·순위)가 나온 구역은 "더 보기"에 같은 카드를 또 만들지 않는다.
    ...(meta.sections ?? []).filter(section => side.some(widget => section.actionIds.includes(widget.key)
      || section.actionIds.includes(widget.sectionKey))).flatMap(section => section.actionIds)])
  const rest = easy.categories.map(item => ({ ...item, tabs: item.tabs.filter(tab => !used.has(tab.id)),
    info: item.info.filter(info => !sideIds.has(info.section)),
    groups: item.groups.map(each => ({ ...each, actions: each.actions.filter(action => !used.has(action.id)),
      tabs: each.tabs.filter(tab => !used.has(tab.id)) })) }))
  // 같은 이름을 먼저 합친 뒤 작은 카드와 중복을 제거한다.
  const merged = new Map()
  const fixedCard = card => card.menu || ['사이트 메뉴', '페이지 글', '내 계정', '입력칸', '다른 서비스'].includes(card.title)
  // 검색 화면의 정렬·쪽 번호처럼 결과가 아닌 버튼이 같은 이름의 결과 카드에 섞이지 않게 따로 둔다.
  const leftovers = searching ? rest.map(item => fixedCard(item) ? item : { ...item, title: '그 밖의 것' }) : rest
  for (const item of [...extraCategories, ...leftovers]) {
    const old = merged.get(item.title)
    if (old) {
      old.menu ||= item.menu
      old.groups.push(...item.groups)
      old.tabs.push(...item.tabs)
      old.info.push(...item.info)
      old.blocks.push(...(item.blocks ?? []))
      old.inputs.push(...(item.inputs ?? []))
    } else merged.set(item.title, { ...item, groups: [...item.groups], tabs: [...item.tabs], info: [...item.info],
      blocks: [...(item.blocks ?? [])], inputs: [...(item.inputs ?? [])] })
  }
  const ids = new Set()
  const links = new Set()
  const identity = item => {
    const href = item.href || meta.actionMemory?.[item.id]?.href
    return href ? `${href}\n${plainLabel(item.label ?? item.title ?? '').trim()}` : null
  }
  const remember = item => {
    ids.add(item.id)
    if (searching && realAddress(item)) mainAddresses.add(realAddress(item))
    const key = identity(item)
    if (key) links.add(key)
  }
  const pageAddresses = new Set([meta.pageUrl, model.url].filter(Boolean).map(url => url.replace(/#.*$/, '')))
  const realAddress = item => {
    const href = item.href || meta.actionMemory?.[item.id]?.href || ''
    return /^https?:/.test(href) && !/#/.test(href) && !pageAddresses.has(href) ? href : null
  }
  const nameScore = label => /^(?:재생\s*시간)?[\d:\s]*$/.test(plainLabel(label)) ? 0 : Math.min(60, Array.from(plainLabel(label)).length)
  // 한 카드에서 같은 주소로 가는 사진·출처·제목 버튼은 제목다운 이름 하나만 남긴다.
  const oneByAddress = list => {
    const best = new Map()
    for (const item of list) {
      const href = realAddress(item)
      if (href && (!best.has(href) || nameScore(item.label) > nameScore(best.get(href).label))) best.set(href, item)
    }
    return new Set(list.filter(item => !realAddress(item) || best.get(realAddress(item)) === item))
  }
  const mainAddresses = new Set(main[0].items.map(realAddress).filter(Boolean))
  const duplicate = item => ids.has(item.id) || mainAddresses.has(realAddress(item)) || (identity(item) && links.has(identity(item)))
  ;[...shortcuts, ...main[0].items, ...sideAccounts].forEach(remember)
  // 주요 탭 기사 소유 카드를 먼저 처리해서 다른 카드로 새지 않게 한다.
  const mainKey = `widget:${mainWidget.key}`
  const ordered = [...merged.values()].sort((a, b) => Number(b.key === mainKey) - Number(a.key === mainKey))
  let cards = []
  for (const item of ordered) {
    const tabs = item.tabs.filter(tab => {
      if (duplicate(tab)) return false
      remember(tab)
      return true
    })
    const single = oneByAddress(item.groups.flatMap(each => each.actions))
    const groups = item.groups.map((each, index) => ({ ...each, key: `${each.key}:${index}`,
      actions: each.actions.filter(action => {
        if (!single.has(action) || searchIds.has(action.id) || duplicate(action)) return false
        remember(action)
        return true
      }), tabs: (each.tabs ?? []).filter(tab => {
        if (duplicate(tab)) return false
        remember(tab)
        return true
      }) }))
    const short = action => ({ ...action, label: plainLabel(withoutTitle(action.label, item.title.replace(/ 더 보기$/, ''))) })
    tabs.forEach((tab, index) => { tabs[index] = short(tab) })
    for (const each of groups) {
      each.actions = each.actions.map(short)
      each.tabs = each.tabs.map(short)
    }
    const entries = groups.flatMap(each => [...each.actions, ...each.tabs])
    const count = tabs.length + entries.length + item.blocks.length + item.inputs.length
    if (count < 3 && !searching && !item.menu && !item.info.length && !['내 계정', '다른 서비스'].includes(item.title)) continue
    if (!count && !item.info.length) continue
    cards.push({ ...item, tabs, groups, count: count || item.info.length,
      preview: entries.slice(0, 3).map(action => action.label).join(' · ') || item.preview })
  }
  const unnamed = card => ['바로 가기', '기사', '분류'].includes(card.title)
  cards.sort((a, b) => Number(unnamed(a)) - Number(unnamed(b))
    || Number(isInterested({ topic: b.topic, label: b.title.replace(/ 더 보기$/, '') })
    || b.key === mainKey && mainTabs.some(tab => tab.interested))
    - Number(isInterested({ topic: a.topic, label: a.title.replace(/ 더 보기$/, '') })
    || a.key === mainKey && mainTabs.some(tab => tab.interested)) || b.count - a.count)
  if (searching) {
    // 결과 구역은 페이지 순서대로, 나머지 버튼은 뒤에 모은다.
    const order = new Map(results.map((widget, index) => [widgetCardKey(widget), index + (isMinorResult(widget) ? 1000 : 0)]))
    const keep = card => order.has(card.key) || fixedCard(card)
    const loose = cards.filter(card => !keep(card))
    cards = cards.filter(keep).sort((a, b) => (order.get(a.key) ?? 2000) - (order.get(b.key) ?? 2000))
    const groups = loose.flatMap(item => [...item.groups, ...(item.tabs.length ? [group(`${item.key}:tabs`, item.tabs)] : [])])
    if (groups.some(item => item.actions.length)) cards.push(card('widget:rest', '그 밖의 것', groups, loose.flatMap(item => item.info)))
  }
  if (cards.length > 10) {
    const last = cards.at(-1).key === 'widget:rest' ? cards.pop() : null
    const rest = [...cards.slice(9), ...(last ? [last] : [])]
    cards = [...cards.slice(0, 9), { ...card('widget:rest', '그 밖의 것',
      rest.flatMap(item => item.groups.map(group => ({ ...group, key: `${item.key}:${group.key}` }))), rest.flatMap(item => item.info)),
      tabs: rest.flatMap(item => item.tabs), blocks: rest.flatMap(item => item.blocks), inputs: rest.flatMap(item => item.inputs) }]
  }
  const toggle = numbered({ label: '더 보기' }, 'others', 'others')
  const others = { ...toggle, expanded: Boolean(expanded.others),
    labels: cards.map(item => item.title),
    cards: expanded.others ? cards.map(item => numbered(item, 'card', item.key)) : [],
    info: [] }
  if (sideAccounts.length) side.push({ key: 'accounts', kind: 'account', accounts: sideAccounts,
    note: accounts.length ? `다른 계정 메뉴는 ${toggle.no}번 더 보기의 "내 계정"에 있어요` : '' })
  return { screen: 'widgets', search, shortcuts, main, side, others, numbers, extraCategories: cards,
    interestBar: interests ? { mode: interests.mode, labels } : { mode: null },
    hidden: easy.home.hiddenNote }
}
