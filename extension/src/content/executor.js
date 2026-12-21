import { validateCommand } from '../shared/schema.js'
import { MESSAGE_TYPES, sendMessage } from '../shared/messages.js'
import { isVisible } from './collect/visible.js'
import { getLabel, readVisibleText } from './collect/label.js'
import { maskText } from './collect/mask.js'
import { needsConfirm } from './confirm.js'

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
      const el = find(id)
      if (!usable(el)) return await missing()
      if (command.action === 'READ') {
        if (el.matches('input, textarea, select') && isSensitiveInput(el)) return result(false, '이 칸은 직접 확인해 주세요')
        const text = maskText(readVisibleText(el))
        if (!text) return result(false, '읽을 글자가 없어요')
        await (ctx.sendMessage ?? sendMessage)(MESSAGE_TYPES.SPEAK, { text })
        return result(true, '글자를 읽어 드릴게요')
      }
      const pending = confirm(el)
      if (pending) return pending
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
