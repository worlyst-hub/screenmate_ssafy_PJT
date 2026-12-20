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

export function buildWidgetView(model, meta, { interests = null, expanded = {} } = {}) {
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
  const matches = lists.filter(widget => topics.includes(toServerTopic(widget.topic)))
  const selected = matches.length ? matches.slice(0, 2) : [[...lists].sort((a, b) => (a.top ?? 0) - (b.top ?? 0))[0]]
  const numbers = []
  const numbered = (item, kind = 'action', target = item.id) => {
    const no = numbers.length + 1
    numbers.push({ no, kind, target })
    return { ...item, no }
  }
  const search = easy.home.search ? { ...easy.home.search,
    submitNo: numbered({ id: easy.home.search.id }, 'search').no } : null
  const main = selected.map(widget => {
    const interested = tab => topics.includes(toServerTopic(tab.topic)) || labels.includes(tab.label)
      || (topics.includes('finance') && /^(증권|금융)$/.test(tab.label))
    const tabs = widget.tabIds.filter(id => actions.has(id)).map(id => actions.get(id))
      .sort((a, b) => Number(interested(b)) - Number(interested(a)))
      .map(tab => numbered({ ...tab, interested: interested(tab) }, 'tab'))
    const items = (expanded[widget.key] ? widget.items : widget.items.slice(0, 6)).map(item => numbered(item))
    const hiddenCount = widget.items.length - items.length
    const more = hiddenCount ? numbered({ label: `${hiddenCount}개 더 보기` }, 'expand', widget.key) : null
    const pager = widget.pager ? { ...widget.pager,
      prev: widget.pager.prevId ? numbered({ id: widget.pager.prevId, label: '이전' }) : null,
      next: widget.pager.nextId ? numbered({ id: widget.pager.nextId, label: '다음' }) : null } : null
    return { ...widget, tabs, items, hiddenCount, more, pager }
  })
  const side = []
  const accounts = (meta.accounts ?? []).filter(id => actions.has(id)).map(id => numbered(actions.get(id)))
  if (accounts.length) side.push({ key: 'accounts', kind: 'account', accounts })
  for (const kind of ['rank', 'weather', 'stock']) {
    if (kind === 'stock' && !topics.includes('finance')) continue
    for (const widget of meta.widgets.filter(item => item.kind === kind)) {
      side.push({ ...widget, next: widget.rank?.nextId
        ? numbered({ id: widget.rank.nextId, label: '다음 순위' }) : null })
    }
  }
  const used = new Set([...selected.flatMap(widget => [...widget.items.map(item => item.id), ...widget.tabIds]),
    ...side.map(widget => widget.key)])
  const cards = easy.categories.filter(card => card.blocks?.length || card.inputs?.length
    || card.groups.some(group => [...group.actions, ...group.tabs].some(action => !used.has(action.id))))
  const remainingInfo = meta.widgets.filter(widget => ['stock', 'info'].includes(widget.kind)
    && !side.some(item => item.key === widget.key))
  const extraCategories = remainingInfo.map(widget => ({ key: `widget:${widget.key}`, title: widget.title,
    count: widget.stock?.length || 1, preview: widget.text, tabs: [], groups: [],
    info: [{ title: widget.title, lines: [widget.text] }], hiddenCount: 0, next: null }))
  const shortcuts = easy.home.shortcuts.filter(action => !used.has(action.id))
  if (shortcuts.length) extraCategories.push({ key: 'widget:shortcuts', title: '바로 가기',
    count: shortcuts.length, preview: shortcuts.slice(0, 3).map(action => action.label).join(' · '),
    tabs: [], groups: [{ key: 'shortcuts', kind: 'buttons', actions: shortcuts }], info: [], next: null })
  cards.push(...extraCategories)
  const toggle = numbered({ label: '다른 것도 보기' }, 'others', 'others')
  const others = { ...toggle, expanded: Boolean(expanded.others),
    labels: cards.map(card => card.title),
    cards: expanded.others ? cards.map(card => numbered(card, 'card', card.key)) : [],
    info: [] }
  return { screen: 'widgets', search, main, side, others, numbers, extraCategories,
    interestBar: interests ? { mode: interests.mode, labels } : { mode: null },
    hidden: easy.home.hiddenNote }
}
