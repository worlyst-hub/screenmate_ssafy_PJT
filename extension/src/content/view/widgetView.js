import { buildEasyView } from './easyView.js'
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
const HOME_LIMIT = 9

// 포털 첫 화면: 검색 → 자주 쓰는 서비스 4개 → 오늘의 뉴스 3개 → (오른쪽 정보 카드) → 더 보기.
// 번호는 위에서 아래 순서로 붙이고, 펼치기 전 번호는 9개를 넘기지 않는다.
export function buildWidgetView(model, meta, { interests = null, expanded = {}, recommendations = [] } = {}) {
  const lists = (meta.widgets ?? []).filter(widget => widget.kind === 'list' && widget.items.length >= 3)
  if (!lists.length) return null
  // 알림이 떠 있는 동안에는 기존 알림 우선 화면을 유지한다.
  if (meta.dialog?.actionIds.length || meta.dialog?.blockIds.length) return null
  const easy = buildEasyView(model, meta)
  const topics = Array.isArray(interests?.topics) ? interests.topics.map(toServerTopic).filter(Boolean) : []
  const labels = topics.map(topic => topicNames[topic])
  const actions = new Map([...model.actions, ...model.nav].map(action => [action.id, {
    ...action, label: meta.labels?.[action.id] || action.label, icon: meta.icons?.[action.id],
    selected: meta.selectedTabs?.includes(action.id) ?? false,
  }]))
  const byTop = items => [...items].sort((a, b) => (a.top ?? 0) - (b.top ?? 0))
  // 날씨·증시 값 링크가 대부분인 목록(예: 코스피·코스닥 그래프)은 오른쪽 정보 카드로 보이므로 주요 목록에서 뺀다.
  const infoIds = new Set((meta.sections ?? []).filter(section => section.role === 'info').flatMap(section => section.actionIds))
  const isInfoList = widget => widget.items.filter(item => infoIds.has(item.id)).length * 2 >= widget.items.length
  // 주요 목록: 관심 주제와 맞는 목록 → 기사 제목 목록(headline) → 언론사 로고판·피드·상품이 아닌 목록 → 아무 목록
  const interested = lists.filter(widget => widget.role !== 'directory' && topics.includes(toServerTopic(widget.topic)))
  const headlines = lists.filter(widget => widget.role === 'headline' && !isInfoList(widget))
  const plain = lists.filter(widget => !['directory', 'feed', 'product'].includes(widget.role) && !isInfoList(widget))
  // 재생시간이 붙은 동영상 목록은 기사 제목 목록보다 뒤로 미룬다.
  const isVideo = widget => widget.items.some(item => /재생시간|(?:^|\s)\d{1,2}:\d{2}(?:\s|$)/.test(item.title))
  const articles = items => [...byTop(items.filter(widget => !isVideo(widget))), ...byTop(items.filter(isVideo))]
  let picked = interested[0] ?? articles(headlines)[0] ?? articles(plain)[0] ?? byTop(lists)[0]
  // 기사 목록 위젯이 없고(동영상·상품뿐) 기사 제목 구역(headline)이 있으면, 같은 이름 구역의 긴 제목 링크를 모아 쓴다.
  if (!interested.length && (isVideo(picked) || !['headline', undefined].includes(picked.role))) {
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
  const mainWidget = { ...picked, title: picked.title || '오늘의 뉴스' }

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
  const shortcutIds = (meta.shortcuts ?? []).filter(id => actions.has(id) && !accountIds.has(id))
  let tiles = shortcutIds.slice(0, 4).map(id => ({ ...actions.get(id) }))
  const pick = recommendations.find(item => actions.has(item.id) && !accountIds.has(item.id))
  if (pick) {
    const tile = { ...actions.get(pick.id), recommended: true, reason: pick.reason || '' }
    const index = tiles.findIndex(item => item.id === pick.id)
    if (index >= 0) tiles[index] = tile
    else tiles = [...tiles.slice(0, 3), tile]
  }
  const shortcuts = tiles.map(item => numbered(item))

  // 뉴스 항목 수는 남은 번호에 맞춘다(마지막 번호는 "더 보기").
  const room = Math.max(1, Math.min(shortcuts.length ? 3 : 6, HOME_LIMIT - numbers.length - 1))
  const main = [{ ...mainWidget, tabs: [], items: mainWidget.items.slice(0, room).map(item => numbered(item)),
    hiddenCount: Math.max(0, mainWidget.items.length - room), more: null, pager: null }]

  // 오른쪽 정보 카드는 보기 전용(번호 없음).
  const side = []
  for (const kind of ['weather', 'stock', 'rank']) {
    const widget = (meta.widgets ?? []).find(item => item.kind === kind)
    if (!widget) continue
    side.push(kind === 'stock' ? { ...widget, stock: widget.stock.slice(0, 3) } : { ...widget, next: null })
  }

  // "더 보기" 안 카드
  const asAction = item => ({ id: item.id, label: item.title, icon: null })
  const group = (key, list, kind = 'buttons') => ({ key, kind, actions: list, tabs: [] })
  const card = (key, title, groups, info = []) => {
    const all = groups.flatMap(item => item.actions)
    return { key, title, count: all.length || info.length, preview: all.slice(0, 3).map(item => item.label).join(' · ')
      || info.map(item => item.lines.join(' ')).join(' '), tabs: [], groups, info, hiddenCount: 0, next: null }
  }
  const isInterested = tab => topics.includes(toServerTopic(tab.topic)) || labels.includes(tab.label)
    || (topics.includes('finance') && /^(증권|금융)$/.test(tab.label))
  const extraCategories = []
  const restShortcuts = shortcutIds.filter(id => !tiles.some(item => item.id === id)).map(id => actions.get(id))
  if (restShortcuts.length) extraCategories.push(card('widget:shortcuts', '다른 서비스', [group('shortcuts', restShortcuts)]))
  const mainTabs = mainWidget.tabIds.filter(id => actions.has(id)).map(id => actions.get(id))
    .sort((a, b) => Number(isInterested(b)) - Number(isInterested(a)))
  extraCategories.push(card(`widget:${mainWidget.key}`, mainWidget.title ? `${mainWidget.title} 더 보기` : '뉴스 더 보기',
    [...(mainTabs.length ? [group('tabs', mainTabs)] : []), group('items', mainWidget.items.map(asAction), 'articles')]))
  for (const widget of lists.filter(item => item.key !== mainWidget.key && !isInfoList(item))) {
    extraCategories.push(card(`widget:${widget.key}`, widget.title || roleNames[widget.role] || '목록',
      [group('items', widget.items.map(asAction), widget.role === 'headline' ? 'articles' : 'buttons')]))
  }
  const accounts = [...accountIds].map(id => actions.get(id))
  if (accounts.length) extraCategories.push(card('widget:accounts', '내 계정', [group('accounts', accounts)]))
  for (const widget of (meta.widgets ?? []).filter(item => item.kind === 'info')) {
    extraCategories.push(card(`widget:${widget.key}`, widget.title || '정보', [], [{ title: widget.title, lines: [widget.text] }]))
  }
  const used = new Set([...shortcutIds, ...tiles.map(item => item.id), ...accountIds,
    ...lists.flatMap(widget => [...widget.items.map(item => item.id), ...widget.tabIds]),
    // 오른쪽 정보 카드(날씨·증시·순위)가 나온 구역은 "더 보기"에 같은 카드를 또 만들지 않는다.
    ...(meta.sections ?? []).filter(section => side.some(widget => section.actionIds.includes(widget.key)
      || section.actionIds.includes(widget.sectionKey))).flatMap(section => section.actionIds)])
  const cards = [...extraCategories, ...easy.categories.filter(item => item.blocks?.length || item.inputs?.length
    || item.groups.some(each => [...each.actions, ...each.tabs].some(action => !used.has(action.id))))]
  const toggle = numbered({ label: '더 보기' }, 'others', 'others')
  const others = { ...toggle, expanded: Boolean(expanded.others),
    labels: cards.map(item => item.title),
    cards: expanded.others ? cards.map(item => numbered(item, 'card', item.key)) : [],
    info: [] }
  if (accounts.length) side.push({ key: 'accounts', kind: 'account', accounts: [],
    note: `로그인·회원가입은 ${toggle.no}번 더 보기의 "내 계정"에 있어요` })
  return { screen: 'widgets', search, shortcuts, main, side, others, numbers, extraCategories,
    interestBar: interests ? { mode: interests.mode, labels } : { mode: null },
    hidden: easy.home.hiddenNote }
}
