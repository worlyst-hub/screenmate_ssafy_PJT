import test from 'node:test'
import assert from 'node:assert/strict'
import { runCommand } from './executor.js'

test('올바른 명령은 안내 결과를 반환한다', () => {
  for (const command of [
    { action: 'OPEN', target: '2번' },
    { action: 'BACK' },
    { action: 'SCROLL', direction: 'down' },
  ]) {
    const result = runCommand(command)
    assert.equal(result.ok, true)
    assert.ok(result.message.length > 0)
    assert.equal(result.command, command)
  }
})

test('잘못된 명령은 실패 결과를 반환한다', () => {
  const result = runCommand({ action: 'SCROLL', direction: 'sideways' })
  assert.equal(result.ok, false)
  assert.match(result.message, /다시 말씀/)
})

test('MODE 명령은 주입된 오버레이 함수만 호출한다', () => {
  const calls = []
  const controls = { openOverlay: () => calls.push('open'), closeOverlay: () => calls.push('close') }
  runCommand({ action: 'MODE', value: 'easy' }, controls)
  runCommand({ action: 'MODE', value: 'badge' }, controls)
  runCommand({ action: 'MODE', value: 'off' }, controls)
  assert.deepEqual(calls, ['open', 'close'])
})
