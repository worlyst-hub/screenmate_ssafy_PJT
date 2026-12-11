import { validateCommand } from '../shared/schema.js'

export function runCommand(command, { openOverlay = () => {}, closeOverlay = () => {} } = {}) {
  if (!validateCommand(command).ok) return { ok: false, message: '알아듣지 못했어요. 다시 말씀해 주세요', command }

  const messages = {
    OPEN: `${command.target}을(를) 누를게요`,
    SEARCH: `${command.query}을(를) 검색할게요`,
    SCROLL: command.direction === 'down' ? '아래로 내릴게요' : '위로 올릴게요',
    BACK: '뒤로 갈게요',
    READ: `${command.target}을(를) 읽을게요`,
    SUMMARIZE: '화면을 요약할게요',
    ZOOM: command.direction === 'in' ? '글자를 키울게요' : '글자를 줄일게요',
    MODE: command.value === 'easy' ? '쉬운 화면을 켤게요' : command.value === 'off' ? '쉬운 화면을 끌게요' : '번호 표시를 준비 중이에요',
    HELP: '도움말을 보여 줄게요',
    UNKNOWN: command.reply,
  }
  if (command.action === 'MODE') {
    if (command.value === 'easy') openOverlay()
    if (command.value === 'off') closeOverlay()
  }
  console.info('[ScreenMate] 실행(가짜)', command)
  return { ok: true, message: `${messages[command.action]} (준비 중)`, command }
}
