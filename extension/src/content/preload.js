import { collectPage } from './collect/index.js'
import { readVisibleText } from './collect/label.js'
import { maskText } from './collect/mask.js'
import { isVisible } from './collect/visible.js'
import { actionSection } from './executor.js'
import { getLabel } from './collect/label.js'

const find = (doc, id) => [...doc.querySelectorAll('[data-sm-id]')].find(el => el.dataset.smId === id)
const groupKey = ids => [...ids].sort().join('|')
const matching = (page, ids) => page.meta.widgets?.find(widget => widget.kind === 'list'
  && groupKey(widget.tabIds ?? []) === groupKey(ids))
const pause = ms => new Promise(resolve => setTimeout(resolve, ms))

// 수집기가 탭으로 판정한 ID만 받는다. 이동 링크·폼 제출은 자동 실행하지 않는다.
export function safeTab(doc, id, tabIds) {
  const el = find(doc, id)
  if (!tabIds.includes(id) || !el?.isConnected || !isVisible(el) || el.closest('#screenmate-root, [inert], [aria-disabled="true"]')
    || el.matches(':disabled, [disabled]') || typeof el.click !== 'function') return null
  if (el.form && (el.matches('button') && el.type === 'submit' || el.matches('input[type="submit"], input[type="image"]'))) return null
  const link = el.closest('[href]')
  if (link) {
    const href = link.getAttribute('href')?.trim()
    // 빈 주소와 해시만 제자리 탭 조작으로 허용한다.
    if (href && !href.startsWith('#')) return null
  }
  return el
}

function listBox(doc, widget) {
  const elements = [...widget.tabIds, ...widget.items.map(item => item.id)].map(id => find(doc, id)).filter(Boolean)
  let box = elements[0]?.parentElement
  while (box && !elements.every(el => box.contains(el))) box = box.parentElement
  return box && !box.matches('body, html') ? box : null
}

function linkText(box) {
  return [...box.querySelectorAll('a[href], [role="link"]')]
    .filter(el => !el.closest('[role="tablist"]') && el.getAttribute('role') !== 'tab')
    .map(el => maskText(readVisibleText(el))).filter(Boolean).join('\n')
}

async function waitForChange(box, before, deadline, stopped, now, sleep) {
  while (!stopped() && now() < deadline) {
    await sleep(Math.min(25, deadline - now()))
    if (!stopped() && box.isConnected && linkText(box) !== before) return true
  }
  return false
}

// 화면에 기억한 주소·이름은 meta에만 두며 서버 모델에는 넣지 않는다.
export function withActionMemory(page, doc = document) {
  const actionMemory = {}
  const targets = [...(page.model.actions ?? []), ...(page.model.nav ?? []),
    ...(page.meta.widgets ?? []).flatMap(widget => widget.items ?? [])]
  for (const item of targets) {
    const el = find(doc, item.id)
    actionMemory[item.id] = { label: el ? getLabel(el) : item.label || item.title || '',
      href: el?.matches('a[href]') ? el.href : '', section: actionSection(el) }
  }
  // 숨은 실시간 순위 줄은 data-sm-id가 없어 rank:N 으로 기억한다(주소로 다시 찾기).
  for (const widget of (page.meta.widgets ?? []).filter(item => item.kind === 'rank')) {
    for (const item of widget.rank?.items ?? []) {
      if (!item.id && item.href) actionMemory[`rank:${item.no}`] = { label: item.text, href: item.href, section: widget.title || '' }
    }
  }
  return { ...page, meta: { ...page.meta, actionMemory } }
}

function saveTab(meta, tabId, widget, doc) {
  meta.tabItems[tabId] = widget.items.map((item, index) => {
    const id = `cached:${tabId}:${index}`
    const el = find(doc, item.id)
    meta.actionMemory[id] = { label: el ? getLabel(el) : item.title,
      href: el?.href ?? '', section: actionSection(el) }
    return { ...item, id }
  })
}

// 명령 뒤에는 남아 있는 탭의 기사 기억만 보존하고 현재 탭을 갱신한다.
export function cacheSelectedTabs(page, previous = {}, doc = document) {
  const next = withActionMemory(page, doc)
  const validIds = new Set((next.meta.widgets ?? []).flatMap(widget => widget.tabIds ?? []))
  next.meta.tabItems = Object.fromEntries(Object.entries(previous.tabItems ?? {}).filter(([id]) => validIds.has(id)))
  const cachedIds = new Set(Object.values(next.meta.tabItems).flat().map(item => item.id))
  next.meta.actionMemory = { ...Object.fromEntries(Object.entries(previous.actionMemory ?? {})
    .filter(([id]) => cachedIds.has(id))), ...next.meta.actionMemory }
  for (const widget of next.meta.widgets ?? []) {
    if (widget.kind !== 'list' || widget.tabIds?.length < 2) continue
    const selected = widget.tabIds?.find(id => next.meta.selectedTabs?.includes(id))
    if (selected) saveTab(next.meta, selected, widget, doc)
  }
  return next
}

export async function preloadTabs(initial, {
  doc = document, collect = () => collectPage({ doc }), signal,
  now = () => Date.now(), sleep = pause,
} = {}) {
  const page = withActionMemory(initial, doc)
  page.meta.tabItems = {}
  const address = doc.location.href
  const stopped = () => signal?.aborted || doc.location.href !== address
  const deadline = now() + 2000
  const groups = [...new Map((page.meta.widgets ?? [])
    .filter(widget => widget.kind === 'list' && widget.tabIds?.length >= 2)
    .map(widget => [groupKey(widget.tabIds), widget])).values()].slice(0, 3)
  for (const widget of groups) {
    if (stopped() || now() >= deadline) break
    const original = widget.tabIds.find(id => page.meta.selectedTabs?.includes(id)
      || find(doc, id)?.getAttribute('aria-selected') === 'true')
    const restore = original && safeTab(doc, original, widget.tabIds)
    const box = listBox(doc, widget)
    // 선택 상태를 알 수 없으면 원래 화면을 복원할 수 없으므로 누르지 않는다.
    if (!restore || !box) continue
    saveTab(page.meta, original, widget, doc)
    let touched = false
    try {
      for (const id of widget.tabIds.filter(id => id !== original).slice(0, 7)) {
        if (stopped() || now() >= deadline) break
        if (id === original) continue
        const tab = safeTab(doc, id, widget.tabIds)
        if (!tab) continue
        const before = linkText(box)
        touched = true
        tab.click()
        if (!await waitForChange(box, before, Math.min(deadline, now() + 1000), stopped, now, sleep)) continue
        if (stopped() || now() >= deadline) break
        const next = await collect()
        if (stopped() || now() >= deadline) break
        Object.assign(page.meta.actionMemory, withActionMemory(next, doc).meta.actionMemory)
        const list = matching(next, widget.tabIds)
        if (list) saveTab(page.meta, id, list, doc)
      }
    } finally {
      // 닫힌 경우에도 같은 문서의 원래 탭만 복원한다. 주소 변경 뒤에는 클릭하지 않는다.
      if (touched && doc.location.href === address) {
        const tab = safeTab(doc, original, widget.tabIds)
        if (tab) {
          const before = linkText(box)
          tab.click()
          if (!stopped() && now() < deadline) {
            await waitForChange(box, before, Math.min(deadline, now() + 1000), stopped, now, sleep)
          }
        }
      }
    }
  }
  return page
}

