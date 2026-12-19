import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { validatePageModel, validateCommand } from './schema.js';
import { MESSAGE_TYPES, createMessage, sendMessage, receiveMessage } from './messages.js';

for (const name of ['news-article', 'public-service', 'search-result']) {
  test(`${name} PageModel`, () => {
    const model = JSON.parse(readFileSync(new URL(`./mocks/${name}.json`, import.meta.url), 'utf8'));
    assert.deepEqual(validatePageModel(model), { ok: true, errors: [] });
    assert.ok(model.blocks.length > 0);
    assert.ok(model.actions.length > 0);
    assert.deepEqual(model.actions.map(action => action.no), model.actions.map((_, i) => i + 1));
  });
}

test('잘못된 PageModel과 Command는 실패한다', () => {
  assert.equal(validatePageModel({ blocks: [], actions: [], inputs: [], nav: [] }).ok, false);
  assert.equal(validateCommand({ action: 'OPEN' }).ok, false);
  assert.equal(validateCommand({ action: 'MODE', value: 'invalid' }).ok, false);
  assert.deepEqual(validateCommand({ action: 'BACK' }), { ok: true, errors: [] });
});

test('메시지 모듈은 chrome 없이 import할 수 있다', () => {
  assert.equal(MESSAGE_TYPES.PAGE_PARSED, 'PAGE_PARSED');
  assert.equal(typeof sendMessage, 'function');
  assert.equal(typeof receiveMessage, 'function');
});

test('기존 메시지 뒤에 이용 기록과 추천 종류만 추가한다', () => {
  assert.deepEqual(Object.values(MESSAGE_TYPES), ['PAGE_PARSED', 'RUN_COMMAND', 'COMMAND_RESULT',
    'SPEECH_TEXT', 'SPEAK', 'OVERLAY_TOGGLE', 'SET_MODE', 'PHONE_PAIR', 'PHONE_STATUS',
    'SETTINGS_UPDATED', 'ACTION_LOG', 'RECOMMEND']);
  for (const type of [MESSAGE_TYPES.ACTION_LOG, MESSAGE_TYPES.RECOMMEND]) {
    assert.deepEqual(createMessage(type, { url: 'https://example.test/' }),
      { type, payload: { url: 'https://example.test/' } });
  }
});

test('메시지는 { type, payload } 봉투로 만든다', () => {
  assert.deepEqual(createMessage(MESSAGE_TYPES.OVERLAY_TOGGLE), { type: 'OVERLAY_TOGGLE' });
  assert.deepEqual(createMessage(MESSAGE_TYPES.RUN_COMMAND, { action: 'BACK' }), { type: 'RUN_COMMAND', payload: { action: 'BACK' } });
  assert.throws(() => createMessage('NOT_A_TYPE'));
});
