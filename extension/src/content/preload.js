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

// 기사 목록으로 확인한 탭 묶음만 기억하고, 현재 수집에서 사라진 묶음은 버린다.
function headlineTabGroups(meta, previous = {}) {
  const groups = (meta.widgets ?? []).filter(widget => widget.kind === 'list' && widget.tabIds?.length >= 2)
  const known = new Set([
    ...(previous.headlineTabGroups ?? []),
    ...(previous.widgets ?? []).filter(widget => widget.kind === 'list' && widget.role === 'headline').map(widget => widget.tabIds ?? []),
    ...groups.filter(widget => widget.role === 'headline').map(widget => widget.tabIds),
  ].map(groupKey))
  return [...new Map(groups.filter(widget => known.has(groupKey(widget.tabIds)))
    .map(widget => [groupKey(widget.tabIds), [...widget.tabIds]])).values()]
}

// 수집기가 탭으로 판정한 ID만 받는다. 이동 링크·폼 제출은 자동 실행하지 않는다.
export function safeTab(doc, id, tabIds) {
  const el = find(doc, id)
  if (!tabIds.includes(id) || !el?.isConnected || !isVisible(el) || el.closest('#screenmate-root, [inert], [aria-disabled="true"]')
    || el.matches(':disabled, [disabled]') || typeof el.click !== 'function') return null
  if (el.form && (el.matches('button') && el.type === 'submit' || el.matches('input[type="submit"], input[type="image"]'))) return null
  const link = el.closest('[href]')
  if (link) {
    const href = link.getAttribute('href')?.trim()
    // 빈 주소·해시와 아무 동작도 없는 javascript 주소만 허용한다.
    const noop = /^javascript:\s*(?:;|void\s*\(\s*0\s*\)\s*;?)?\s*$/i.test(href)
    if (href && !href.startsWith('#') && !noop) return null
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
    ...(page.meta.widgets ?? []).flatMap(widget => widget.items ?? []),
    ...(page.meta.results?.groups ?? []).flatMap(group => group.items)]
  for (const item of targets) {
    const el = find(doc, item.id)
    actionMemory[item.id] = { label: el ? getLabel(el) : item.label || item.title || '',
      href: el?.matches('a[href]') ? el.href : '', section: actionSection(el) }
  }
  for (const menu of page.meta.menus ?? []) {
    for (const item of menu.items) {
      actionMemory[item.id] = { label: item.label, href: item.href, section: menu.title, hrefOnly: true }
    }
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
  next.meta.headlineTabGroups = headlineTabGroups(next.meta, previous)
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
  page.meta.headlineTabGroups = headlineTabGroups(page.meta, initial.meta)
  const address = doc.location.href
  const stopped = () => signal?.aborted || doc.location.href !== address
  const deadline = now() + 2000
  const candidates = [...new Map((page.meta.widgets ?? [])
    .filter(widget => widget.kind === 'list' && widget.tabIds?.length >= 2
      && !['product', 'directory'].includes(widget.role))
    .map(widget => [groupKey(widget.tabIds), widget])).values()]
    .sort((a, b) => (a.top ?? 0) - (b.top ?? 0))
  const headline = candidates.find(widget => widget.role === 'headline')
  // 위쪽 피드는 다른 탭에서 기사 목록이 될 수 있다. 아래쪽 쇼핑 피드는 읽지 않는다.
  const groups = headline ? candidates.filter(widget => widget === headline
    || widget.role === 'feed' && (widget.top ?? 0) < (headline.top ?? 0)) : candidates.slice(0, 1)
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
        page.meta.headlineTabGroups = headlineTabGroups(next.meta, { headlineTabGroups: page.meta.headlineTabGroups })
        for (const [id, memory] of Object.entries(withActionMemory(next, doc).meta.actionMemory)) {
          if (!Object.hasOwn(page.meta.actionMemory, id)) page.meta.actionMemory[id] = memory
        }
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

