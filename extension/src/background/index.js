chrome.commands.onCommand.addListener(async (command) => {
  if (command !== 'toggle-overlay') return

  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true })
  if (!tab?.id) return

  try {
    await chrome.tabs.sendMessage(tab.id, { type: 'OVERLAY_TOGGLE' })
  } catch {
    // 확장 프로그램이 접근할 수 없는 탭에는 content script가 없다.
  }
})
