// 실행 결과를 받은 음성 명령에만 사용한다. 화면 버튼 클릭에서는 부르지 않는다.
export function commandReply(command, result) {
  if (command.action === 'SUMMARIZE') return ''
  if (result?.needsConfirm) return '화면에서 한 번 더 확인해 주세요.'
  if (!result?.ok) return result?.message || '현재 화면의 번호를 확인해 주세요.'
  switch (command.action) {
    case 'OPEN': return `네, ${command.target}번을 열게요.`
    // 인용 뒤에 조사를 붙이지 않아 한글·숫자·외국어 검색어 모두 자연스럽게 읽는다.
    case 'SEARCH': return `네, “${command.query}” 검색할게요.`
    case 'SCROLL': return command.direction === 'up' ? '네, 위로 올릴게요.' : '네, 아래로 내릴게요.'
    case 'ZOOM': return command.direction === 'in' ? '네, 글자를 키울게요.' : '네, 글자를 줄일게요.'
    case 'BACK': return '네, 이전 화면으로 돌아갈게요.'
    case 'MODE': return command.value === 'badge' ? '네, 번호를 보여 드릴게요.'
      : command.value === 'easy' ? '네, 쉬운 화면을 켤게요.' : '네, 원래 화면으로 바꿀게요.'
    default: return ''
  }
}
