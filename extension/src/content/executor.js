import { validateCommand } from '../shared/schema.js'
import { MESSAGE_TYPES, sendMessage } from '../shared/messages.js'
import { isVisible } from './collect/visible.js'
import { getLabel, readVisibleText } from './collect/label.js'
import { maskText } from './collect/mask.js'
import { needsConfirm } from './confirm.js'
import { ownHeading, headingText } from './collect/sections.js'

// 화면용 기억과 재탐색에서 같은 구역 제목 판정을 쓴다. 입력값은 읽지 않는다.
export function actionSection(el) {
  for (let box = el?.parentElement; box && !box.matches('body, html'); box = box.parentElement) {
    const heading = ownHeading(box, { isVisible }, el)
    const title = heading ? headingText(heading, { isVisible }) : box.getAttribute('aria-label') || box.getAttribute('title')
    if (title) return maskText(title).replace(/\s+/g, ' ').trim().slice(0, 80)
  }
  return ''
}

const usableAction = el => el && isVisible(el) && !el.matches(':disabled, [disabled]')
  && !el.closest('#screenmate-root, [inert], [aria-disabled="true"]')

export function resolveActionTarget(id, doc, memory) {
  const original = [...doc.querySelectorAll('[data-sm-id]')].find(el => el.dataset.smId === id)
  const currentHref = original?.matches('a[href]') ? original.href : ''
  // 같은 ID가 다른 링크에 재사용되면 글자가 같아도 원래 대상으로 취급하지 않는다.
  const changedHref = memory && (memory.href ? currentHref !== memory.href : /^https?:/i.test(currentHref))
  if (usableAction(original) && !changedHref) return { el: original, memory: null }
  if (!memory) return null
  const candidates = [...doc.querySelectorAll('a[href], button, [role="link"], [role="button"]')]
    .filter(el => usableAction(el) && !(changedHref && el === original))
  // 'javascript:;'·'#'처럼 여러 탭이 함께 쓰는 주소로는 대상을 가려낼 수 없다.
  const ownHref = /^https?:/i.test(memory.href ?? '') && !memory.href.endsWith('#')
  const sameHref = ownHref && candidates.find(el => el.matches('a[href]') && el.href === memory.href)
  if (sameHref) return { el: sameHref, memory }
  // 숨은 메뉴는 이름만 같은 다른 목적지로 바꾸지 않고 기억한 주소를 연다.
  const sameLabel = candidates.filter(el => !memory.hrefOnly && maskText(getLabel(el)) === memory.label
    && (!memory.section || actionSection(el) === memory.section))
  if (sameLabel.length === 1) return { el: sameLabel[0], memory }
  try {
    const url = new URL(memory.href)
    if (['http:', 'https:'].includes(url.protocol)) return { href: url.href, memory }
  } catch { /* 주소가 없거나 올바르지 않으면 다시 읽기를 안내한다. */ }
  return null
}

export function isSensitiveInput(el) {
  const autocomplete = el.getAttribute('autocomplete') ?? ''
  const names = ['name', 'id', 'aria-label', 'placeholder'].map(key => el.getAttribute(key) ?? '').join(' ')
    + Array.from(el.labels ?? []).map(label => label.textContent).join(' ')
  return el.type === 'password' || /(?:cc-\S*|new-password|current-password)/i.test(autocomplete)
    || /카드|주민|계좌|비밀번호|password|card.?number|account.?number|ssn/i.test(names)
}

export async function runCommand(command, ctx = {}) {
  const result = (ok, message, extra = {}) => ({ ok, message, command, ...extra })
  if (!validateCommand(command).ok) return result(false, '알아듣지 못했어요. 다시 말씀해 주세요')
  const doc = ctx.doc ?? globalThis.document
  const win = doc?.defaultView ?? globalThis.window
  const find = id => Array.from(doc?.querySelectorAll('[data-sm-id]') ?? [])
    .find(el => el.getAttribute('data-sm-id') === id)
  const usable = el => el && isVisible(el) && !el.matches(':disabled')
    && !el.closest('[inert], [aria-disabled="true"]')
  const missing = async () => {
    await ctx.refresh?.()
    return result(false, '그 버튼을 찾지 못했어요. 화면을 다시 읽을게요')
  }
  const confirm = el => !ctx.confirmed && needsConfirm(el, getLabel(el))
    ? result(false, `"${getLabel(el) || '이 버튼'}"를 누를까요?`, { needsConfirm: true }) : null
  try {
    let id = command.target ?? command.input
    if (command.target && /^\d+(?:번)?$/.test(command.target.trim())) {
      id = await ctx.resolveNumber?.(Number(command.target.trim().replace(/번$/, '')), command.action)
      if (id?.action === 'SEARCH') return await runCommand(id, ctx)
      // 화면 내부 카드·검색 번호는 오버레이에서 처리한다.
      if (id === true) return result(true, '선택한 화면을 보여 드릴게요')
    }
    console.info('[ScreenMate] 실행', command.action, /^[a-z]\d+$/i.test(id ?? '') ? id : '')
    if (command.action === 'OPEN' || command.action === 'READ') {
      if (ctx.confirmed && ctx.confirmGuard && !ctx.confirmGuard()) return await missing()
      const memory = ctx.getActionMemory?.(id) ?? ctx.actionMemory?.[id]
      const target = resolveActionTarget(id, doc, memory)
      if (!target) return await missing()
      const { el } = target
      // 주소 이동도 기억한 이름으로 확인한다. 현재 요소의 위험 이름 역시 확인한다.
      const remembered = doc.createElement(memory?.href ? 'a' : 'button')
      if (memory?.href) remembered.setAttribute('href', memory.href)
      remembered.textContent = memory?.label ?? ''
      if (!ctx.confirmed && (command.action === 'OPEN' || target.href)
        && (el && needsConfirm(el, getLabel(el)) || memory && needsConfirm(remembered, memory.label))) {
        const pending = result(false, `"${memory?.label || getLabel(el) || '이 버튼'}"를 누를까요?`, { needsConfirm: true })
        const address = doc.location.href
        const fingerprint = node => node && [getLabel(node), node.getAttribute('href'), node.getAttribute('type'),
          node.form?.getAttribute('action'), node.form?.getAttribute('method')].join('|')
        const identity = fingerprint(el)
        const form = el?.form
        Object.defineProperty(pending, 'confirmGuard', { value: () => {
          const next = resolveActionTarget(id, doc, ctx.getActionMemory?.(id) ?? ctx.actionMemory?.[id])
          return doc.location.href === address && next?.el === el && next?.href === target.href
            && fingerprint(el) === identity && el?.form === form
        } })
        return pending
      }
      if (target.href && command.action === 'READ') return await missing()
      if (target.href) {
        (ctx.location ?? win.location).assign(target.href)
        return result(true, '선택한 주소로 이동할게요')
      }
      if (command.action === 'READ') {
        if (el.matches('input, textarea, select') && isSensitiveInput(el)) return result(false, '이 칸은 직접 확인해 주세요')
        const text = maskText(readVisibleText(el))
        if (!text) return result(false, '읽을 글자가 없어요')
        await (ctx.sendMessage ?? sendMessage)(MESSAGE_TYPES.SPEAK, { text })
        return result(true, '글자를 읽어 드릴게요')
      }
      el.scrollIntoView?.({ block: 'center', behavior: 'auto' })
      el.click()
      return result(true, '버튼을 눌렀어요')
    }
    if (command.action === 'SEARCH') {
      const el = find(command.input)
      if (!usable(el)) return await missing()
      if (isSensitiveInput(el)) return result(false, '이 칸은 직접 입력해 주세요')
      if (!el.matches('input:not([type="hidden"]), textarea') || el.readOnly) return result(false, '이 칸은 직접 입력해 주세요')
      const submitId = ctx.getInput?.(command.input)?.submit_id
      const form = el.form
      const submit = form ? form.querySelector('button:not([type]), button[type="submit"], input[type="submit"]')
        : (submitId ? find(submitId) : null)
      if (submitId && !el.form && !usable(submit)) return await missing()
      if (submit) {
        // 폼이 있으면 버튼이 아이콘뿐이라 안 보이는 것으로 판단돼도 폼 제출로 검색한다
        if (!form && !usable(submit)) return await missing()
        const pending = confirm(submit)
        if (pending) return pending
      } else if (el.form?.querySelector('input[type="password"]') && !ctx.confirmed) {
        return result(false, '이 입력 내용을 제출할까요?', { needsConfirm: true })
      }
      const submitLabel = submit ? getLabel(submit) : ''
      const prototype = el.tagName === 'TEXTAREA' ? win.HTMLTextAreaElement.prototype : win.HTMLInputElement.prototype
      Object.getOwnPropertyDescriptor(prototype, 'value').set.call(el, command.query)
      el.dispatchEvent(new win.Event('input', { bubbles: true }))
      el.dispatchEvent(new win.Event('change', { bubbles: true }))
      if (!usable(el) || (!form && submit && !usable(submit))) return await missing()
      // 입력 이벤트가 폼이나 실행 버튼을 바꿨으면 기존 판단으로 제출하지 않는다.
      if (el.form !== form || (submit && getLabel(submit) !== submitLabel)
        || (form && form.querySelector('button:not([type]), button[type="submit"], input[type="submit"]') !== submit)) return await missing()
      if (el.form) el.form.requestSubmit()
      else if (submit) submit.click()
      else {
        el.focus()
        for (const type of ['keydown', 'keypress', 'keyup']) {
          const proceed = el.dispatchEvent(new win.KeyboardEvent(type, { key: 'Enter', code: 'Enter', bubbles: true, cancelable: true }))
          if (!proceed && type !== 'keyup') break
        }
      }
      return result(true, '검색했어요')
    }
    switch (command.action) {
      case 'SCROLL': {
        const container = ctx.isOverlayOpen?.() ? ctx.getScrollContainer?.() : win
        container?.scrollBy({ top: (container === win ? win.innerHeight : container.clientHeight) * 0.8 * (command.direction === 'down' ? 1 : -1), behavior: 'smooth' })
        return result(true, command.direction === 'down' ? '아래로 내릴게요' : '위로 올릴게요')
      }
      case 'BACK':
        if (!await ctx.backToHome?.()) win.history.back()
        return result(true, '뒤로 갈게요')
      case 'ZOOM':
        await ctx.zoom?.(command.direction)
        return result(true, command.direction === 'in' ? '글자를 키울게요' : '글자를 줄일게요')
      case 'MODE':
        if (command.value === 'badge') await ctx.openBadges?.()
        if (command.value === 'easy') await ctx.openOverlay?.()
        if (command.value === 'off') await ctx.closeOverlay?.()
        return result(true, command.value === 'badge' ? '원래 화면에 번호를 표시할게요' : command.value === 'easy' ? '쉬운 화면을 켤게요' : '쉬운 화면을 끌게요')
      case 'HELP':
        await ctx.openOverlay?.()
        return result(true, "번호를 누르거나 '3번'처럼 말하면 그 버튼을 눌러요")
      case 'SUMMARIZE':
        if (ctx.summarize) await ctx.summarize()
        return result(true, ctx.summarize ? '화면을 요약할게요' : '메뉴의 1번 요약 듣기를 눌러 주세요')
      default: return result(true, command.reply)
    }
  } catch {
    return result(false, '실행하지 못했어요. 다시 시도해 주세요')
  }
}
