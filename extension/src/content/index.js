import { mountOverlay } from './mount.js'

let unmountOverlay = null

chrome.runtime.onMessage.addListener((message) => {
  if (message?.type !== 'OVERLAY_TOGGLE') return

  if (unmountOverlay) {
    unmountOverlay()
    unmountOverlay = null
  } else {
    unmountOverlay = mountOverlay(() => {
      unmountOverlay?.()
      unmountOverlay = null
    })
  }
})
