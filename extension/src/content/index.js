import { createHost, openOverlay, closeOverlay, isOverlayOpen } from './mount.js'
import { runCommand } from './executor.js'
import { mountMenu } from '../menu/index.js'
import { MESSAGE_TYPES, createMessage, receiveMessage } from '../shared/messages.js'

function toggleOverlay() {
  if (isOverlayOpen()) closeOverlay()
  else openOverlay()
}

const { menu } = createHost()
mountMenu(menu, {
  runCommand: command => runCommand(command, { openOverlay, closeOverlay }),
  toggleOverlay,
  isOverlayOpen,
})

receiveMessage((message, _sender, sendResponse) => {
  if (message.type === MESSAGE_TYPES.OVERLAY_TOGGLE) toggleOverlay()
  else if (message.type === MESSAGE_TYPES.RUN_COMMAND) {
    const result = runCommand(message.payload, { openOverlay, closeOverlay })
    sendResponse(createMessage(MESSAGE_TYPES.COMMAND_RESULT, result))
  }
}, [MESSAGE_TYPES.OVERLAY_TOGGLE, MESSAGE_TYPES.RUN_COMMAND])
