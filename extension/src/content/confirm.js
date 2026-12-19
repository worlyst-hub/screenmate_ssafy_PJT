// 팀원 2의 확인 단어 목록으로 교체할 수 있도록 한곳에서 관리한다.
export const CONFIRM_WORDS = ['결제', '구매', '주문', '송금', '이체', '출금', '삭제', '탈퇴', '해지', '제출', '신청 완료', '확인 후 결제', 'pay', 'buy', 'order', 'delete', 'remove', 'submit']

export function needsConfirm(el, label = '') {
  const text = [label, el.getAttribute('aria-label'),
    el.matches('button, input[type="submit"], input[type="button"]') ? el.getAttribute('value') : '',
    el.matches('input, textarea, select') ? '' : el.textContent].filter(Boolean).join(' ').toLowerCase()
  // 링크는 버튼처럼 쓰이는 짧은 이름만 본다. "…법안 제출" 같은 기사 제목에는 확인을 묻지 않는다
  const isLink = el.matches('a[href], [role="link"]') && !el.matches('button, [role="button"]')
  if (isLink && Array.from((label || el.textContent || '').replace(/\s+/g, ' ').trim()).length > 12) return false
  // 위험 동작 이름이 붙어 있으면 검색·로그인 문구가 함께 있어도 확인한다.
  if (CONFIRM_WORDS.some(word => text.includes(word))) return true
  if (/검색|search|로그인|회원가입|log\s?in|sign\s?(?:in|up)/i.test(text)) return false
  return el.type === 'submit' && Boolean(el.form?.querySelector('input[type="password"]'))
}
