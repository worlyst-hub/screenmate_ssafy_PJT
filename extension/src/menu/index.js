// 팀원 2 영역. ctx 계약은 content/index.js 참고. 메뉴 내용은 팀원 2가 구현.
export function mountMenu(container, ctx) {
  const button = document.createElement('button')
  button.type = 'button'
  button.textContent = 'ScreenMate'
  button.setAttribute('aria-label', 'ScreenMate 메뉴')
  button.addEventListener('click', ctx.toggleOverlay)
  container.append(button)
  return () => {
    button.removeEventListener('click', ctx.toggleOverlay)
    button.remove()
  }
}
