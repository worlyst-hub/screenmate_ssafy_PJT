import { duplicateSearchIds } from './view/easyView.js'
import { shallowRef } from 'vue'
import { MESSAGE_TYPES, sendMessage } from '../shared/messages.js'
import { isSensitiveInput } from './executor.js'
import { maskText } from './collect/mask.js'
import { toServerTopic, topicFromLabel } from './collect/topic.js'
import { stripSelectionState } from './collect/label.js'
import { isShareLabel } from './collect/kinds.js'

// content와 두 첫 화면이 공유한다. PageModel·Command의 공동 형식에는 필드를 추가하지 않는다.
export const recommendationItems = shallowRef([])
const recommendedCommands = new WeakSet()
let visibleNumbers = []

export function recommendedCommand(id) {
  const command = { action: 'OPEN', target: id }
  recommendedCommands.add(command)
  return command
}
export const isRecommendedCommand = command => recommendedCommands.has(command)
export function setRecommendationNumbers(items) { visibleNumbers = items }
export const resolveRecommendedNumber = no => visibleNumbers.find(item => item.no === no)?.id

export { isDefaultRecommendation } from './view/widgetView.js'

// 홈의 카드 번호까지 예약하되, 아직 펼치지 않은 카드 내부 번호는 사용하지 않는다.
export function homeNumbers(home) {
  return [
    ...(home.dialog?.actions ?? []), ...(home.shortcuts ?? []), ...(home.accounts ?? []),
  ].map(item => ({ no: item.no, kind: 'action', target: item.id })).concat(
    home.search ? [{ no: home.search.submitNo, kind: 'search', target: home.search.id }] : [],
    (home.cards ?? []).map(item => ({ no: item.no, kind: 'card', target: item.key })),
  )
}

export function numberRecommendations(items, numbers) {
  let next = Math.max(0, ...numbers.map(item => item.no)) + 1
  return items.map(item => ({ ...item, no: numbers.find(number =>
    ['action', 'tab'].includes(number.kind) && number.target === item.id)?.no ?? next++ }))
}

function safeLabel(label) {
  if (typeof label !== 'string') return ''
  const normalized = label.normalize('NFKC')
  if (normalized.replace(/\D/g, '').length >= 12
    || /(?:비밀\s*번호|password|passwd|pwd|카드\s*번호)\s*[:=]\s*\S+/i.test(normalized)) return ''
  return Array.from(maskText(label).trim()).slice(0, 100).join('')
}

function safeAction(action, model, doc) {
  if (!action || model.inputs?.some(input => input.id === action.id)) return false
  const element = [...doc.querySelectorAll('[data-sm-id]')].find(el => el.dataset.smId === action.id)
  return Boolean(element && !element.matches('input, textarea, select') && !isSensitiveInput(element))
}

export function actionLogPayload(command, model, meta, doc, location, wasRecommended = false) {
  if (command?.action !== 'OPEN' || !model) return null
  const action = model.actions?.find(item => item.id === command.target)
    ?? model.nav?.find(item => item.id === command.target)
  // 캐시 기사는 현재 DOM에 없을 수 있다. 탭 목록과 이름 기억이 모두 있는 것만 기록한다.
  const tabId = !action && typeof command.target === 'string' && command.target.startsWith('cached:')
    ? Object.entries(meta?.tabItems ?? {}).find(([, items]) => items.some(item => item.id === command.target))?.[0]
    : null
  const memory = tabId && Object.hasOwn(meta?.actionMemory ?? {}, command.target)
    ? meta.actionMemory[command.target] : null
  // 화면용 제목은 순위 숫자를 뗀 이름이라 기록에도 먼저 쓴다.
  const title = memory && meta.tabItems[tabId].find(item => item.id === command.target).title
  if (!memory && !safeAction(action, model, doc)) return null
  const label = safeLabel(memory ? title || memory.label : action.label)
  if (!label) return null
  const id = tabId || action.id
  const widget = meta?.widgets?.find(item => item.items?.some(entry => entry.id === id)
    || item.tabIds?.includes(id) || [item.pager?.prevId, item.pager?.nextId, item.rank?.nextId].includes(id))
  const section = meta?.sections?.find(item => item.actionIds?.includes(id) || (tabId && item.tabIds?.includes(tabId)))
  // 뉴스·스포츠처럼 탭이 여러 개인 목록은 목록 전체 주제가 아니라 누른 탭의 이름으로 주제를 정한다.
  const manyTabs = widget?.tabIds?.length >= 2 && widget.tabIds.includes(id)
  const tabLabel = manyTabs && [...(model.actions ?? []), ...(model.nav ?? [])].find(item => item.id === id)?.label
  const topic = manyTabs ? topicFromLabel(stripSelectionState(tabLabel || ''))
    : toServerTopic(widget?.topic) || toServerTopic(section?.topic)
  return { url: location.origin + location.pathname, action_label: label, topic, was_recommended: wasRecommended }
}

export function recommendationPayload(model, doc, location, meta) {
  // 이미 화면에 표시한 탭·넘김 조작은 기능 추천에서 제외한다.
  const controls = new Set([
    ...(meta?.widgets ?? []).flatMap(widget => [
      ...(widget.tabIds ?? []), widget.pager?.prevId, widget.pager?.nextId, widget.rank?.nextId,
    ]),
    ...(meta?.sections ?? []).flatMap(section => section.tabIds ?? []),
    ...(meta?.sections ?? []).filter(section => section.role === 'info').flatMap(section => section.actionIds ?? []),
    ...(meta?.widgets ?? []).filter(widget => ['weather', 'stock', 'rank'].includes(widget.kind))
      .flatMap(widget => [widget.key, widget.sectionKey, ...(widget.items ?? []).map(item => item.id),
        ...(widget.rank?.items ?? []).map(item => item.id),
        ...(meta?.sections ?? []).filter(section => section.actionIds?.includes(widget.sectionKey)
          || section.actionIds?.includes(widget.key)).flatMap(section => section.actionIds)]),
  ].filter(Boolean))
  const search = model.inputs?.find(input => input.kind === 'search' && !input.sensitive &&
    (meta?.searchInputId === undefined || meta.searchInputId === input.id))
  for (const id of duplicateSearchIds(model, meta ?? {}, search)) controls.add(id)
  const actions = (model.actions ?? []).filter(action => !controls.has(action.id) && !isShareLabel(action.label)
    && safeAction(action, model, doc)
    && (action.kind === 'button' || Array.from(action.label ?? '').length <= 25))
    .map(action => ({ id: action.id, no: action.no, label: safeLabel(action.label), kind: action.kind }))
    .filter(action => action.label).slice(0, 200)
  return { url: location.origin + location.pathname, actions }
}

export function createRecommendationClient({
  send = sendMessage, doc = globalThis.document, location = globalThis.location,
  items = recommendationItems, now = Date.now,
} = {}) {
  let revision = 0
  let previousKey = ''
  let expires = 0
  let currentModel = null
  let pending = null

  function clear() {
    revision += 1
    previousKey = ''
    currentModel = null
    pending = null
    items.value = []
    setRecommendationNumbers([])
  }

  function refresh(model, meta) {
    currentModel = model
    const payload = recommendationPayload(model, doc, location, meta)
    // 쿼리는 전송하지 않지만 같은 경로의 다른 검색 화면으로 바뀐 것은 구별한다.
    const address = location.href
    // 검색창이 생기거나 사라지면 같은 추천 응답도 표시 대상이 달라진다.
    const searches = (model.inputs ?? []).filter(input => input.kind === 'search' && !input.sensitive)
    const key = JSON.stringify([address, payload, searches.map(input => [input.id, input.submit_id])])
    if (key === previousKey && expires > now()) return pending
    previousKey = key
    expires = now() + 60000
    const version = ++revision
    items.value = []
    if (!payload.actions.length) return Promise.resolve()
    pending = Promise.resolve().then(() => send(MESSAGE_TYPES.RECOMMEND, payload)).then(result => {
      if (version !== revision || location.href !== address) return
      const candidates = new Set(payload.actions.map(action => action.id))
      const currentSearches = (currentModel.inputs ?? []).filter(input => input.kind === 'search' && !input.sensitive)
      const searchButtons = new Set(currentSearches.map(input => input.submit_id).filter(Boolean))
      const seen = new Set()
      items.value = (result?.ok && Array.isArray(result.items) ? result.items : []).flatMap(item => {
        if (currentSearches.length && (item?.function_type === 'search' || searchButtons.has(item?.id))) return []
        const action = currentModel.actions.find(action => action.id === item?.id)
        if (!candidates.has(item?.id) || seen.has(item.id) || !safeAction(action, currentModel, doc)
          || typeof item.reason !== 'string') return []
        seen.add(item.id)
        return [{ id: item.id, label: safeLabel(action.label), reason: maskText(item.reason).slice(0, 300),
          ...(typeof (item.reason_type ?? item.reason_kind ?? item.reasonType) === 'string'
            ? { reason_type: item.reason_type ?? item.reason_kind ?? item.reasonType } : {}) }]
      }).slice(0, 5)
    }).catch(() => { if (version === revision) items.value = [] })
    return pending
  }

  function log(payload, result) {
    if (!payload || result?.ok !== true || result.needsConfirm) return
    void Promise.resolve().then(() => send(MESSAGE_TYPES.ACTION_LOG, payload)).catch(() => {})
  }
  return { refresh, clear, log }
}
