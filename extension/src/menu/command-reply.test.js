import test from 'node:test'
import assert from 'node:assert/strict'
import { commandReply } from './command-reply.js'

test('확인이 필요한 버튼은 성공 여부보다 확인 안내가 먼저다', () => {
  for (const ok of [false, true]) assert.equal(commandReply({ action: 'OPEN', target: '1' },
    { ok, needsConfirm: true }), '화면에서 한 번 더 확인해 주세요.')
})

test('명령마다 짧게 답하고 검색어 끝 글자와 관계없이 자연스럽게 읽는다', () => {
  assert.equal(commandReply({ action: 'OPEN', target: '1' }, { ok: true }), '네, 1번을 열게요.')
  for (const query of ['연금', '날씨', 'GPT', '123']) {
    assert.equal(commandReply({ action: 'SEARCH', query }, { ok: true }), `네, “${query}” 검색할게요.`)
  }
  for (const command of [{ action: 'BACK' }, { action: 'SCROLL', direction: 'up' },
    { action: 'SCROLL', direction: 'down' }, { action: 'ZOOM', direction: 'in' },
    { action: 'ZOOM', direction: 'out' }, ...['easy', 'off', 'badge'].map(value => ({ action: 'MODE', value }))]) {
    assert.match(commandReply(command, { ok: true }), /^네, .+\.$/)
  }
})

test('실패 안내는 화면과 같고 요약에는 별도 응답이 없다', () => {
  assert.equal(commandReply({ action: 'OPEN' }, { message: '그 버튼을 찾지 못했어요.' }), '그 버튼을 찾지 못했어요.')
  assert.equal(commandReply({ action: 'OPEN' }), '현재 화면의 번호를 확인해 주세요.')
  assert.equal(commandReply({ action: 'SUMMARIZE' }, { ok: true }), '')
})
