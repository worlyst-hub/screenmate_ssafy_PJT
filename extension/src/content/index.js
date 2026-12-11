import { mountOverlay } from './mount.js'
import { MESSAGE_TYPES, receiveMessage } from '../shared/messages.js'

let unmountOverlay = null

receiveMessage(() => {
  if (unmountOverlay) {
    unmountOverlay()
    unmountOverlay = null
  } else {
    unmountOverlay = mountOverlay(() => {
      unmountOverlay?.()
      unmountOverlay = null
    })
  }
}, [MESSAGE_TYPES.OVERLAY_TOGGLE])
