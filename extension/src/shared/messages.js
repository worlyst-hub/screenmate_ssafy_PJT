/**
 * 확장 내부 메시지 형식 (SKETCH 4-4)
 * 모든 메시지는 { type, payload } 봉투로 보낸다.
 *   type    : MESSAGE_TYPES 중 하나
 *   payload : 메시지별 내용 (PAGE_PARSED → PageModel, RUN_COMMAND → Command 등). 없으면 생략
 */
export const MESSAGE_TYPES = Object.freeze({
  PAGE_PARSED: 'PAGE_PARSED', RUN_COMMAND: 'RUN_COMMAND', COMMAND_RESULT: 'COMMAND_RESULT',
  SPEECH_TEXT: 'SPEECH_TEXT', SPEAK: 'SPEAK', OVERLAY_TOGGLE: 'OVERLAY_TOGGLE',
  SET_MODE: 'SET_MODE', PHONE_PAIR: 'PHONE_PAIR', PHONE_STATUS: 'PHONE_STATUS',
  SETTINGS_UPDATED: 'SETTINGS_UPDATED',
  ACTION_LOG: 'ACTION_LOG', RECOMMEND: 'RECOMMEND',
});

/** @param {string} type @param {unknown} [payload] @returns {{type:string,payload?:unknown}} */
export function createMessage(type, payload) {
  if (!Object.values(MESSAGE_TYPES).includes(type)) throw new Error(`알 수 없는 메시지: ${type}`);
  return payload === undefined ? { type } : { type, payload };
}

/** 확장 런타임(background 등)에 메시지를 보낸다. */
export function sendMessage(type, payload) {
  return chrome.runtime.sendMessage(createMessage(type, payload));
}

/** 특정 탭의 content script에 메시지를 보낸다. */
export function sendToTab(tabId, type, payload) {
  return chrome.tabs.sendMessage(tabId, createMessage(type, payload));
}

/**
 * 메시지를 받는다. types를 주면 그 종류만 listener에 전달한다.
 * @returns {() => void} 등록 해제 함수
 */
export function receiveMessage(listener, types) {
  const wrapped = (message, sender, sendResponse) => {
    if (types && !types.includes(message?.type)) return;
    return listener(message, sender, sendResponse);
  };
  chrome.runtime.onMessage.addListener(wrapped);
  return () => chrome.runtime.onMessage.removeListener(wrapped);
}
