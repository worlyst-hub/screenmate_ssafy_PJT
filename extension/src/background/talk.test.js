import test from 'node:test'
import assert from 'node:assert/strict'
import { createTalkHandler } from './talk.js'
import { createPhonePairHandler } from './phone.js'

const sender = (id = 1, documentId = '문서') => ({ tab: { id }, documentId, frameId: 0 })
const response = answer => ({ ok: true, json: async () => ({ answer }) })
const deferred = () => {
  let resolve
  const promise = new Promise(done => { resolve = done })
  return { promise, resolve }
}
function harness() {
  const saved = new Map()
  const calls = []
  let clock = 1000000
  let reply = async () => response('답변')
  const storage = {
    get: async key => ({ [key]: structuredClone(saved.get(key)) }),
    set: async entries => Object.entries(entries).forEach(([key, value]) => saved.set(key, structuredClone(value))),
    remove: async key => saved.delete(key),
  }
  const post = async (...args) => { calls.push(args); return reply(...args) }
  const create = () => createTalkHandler(storage, post, () => clock)
  const talk = create()
  const shown = async (question, from = sender()) => {
    const result = await talk.ask({ question }, from)
    assert.equal((await talk.acknowledge({ displayedAnswer: result.talkId }, from)).ok, true)
    return result
  }
  return { saved, calls, storage, create, talk, shown, reply: fn => { reply = fn }, tick: ms => { clock += ms } }
}

test('표시한 답변만 최근 3개를 저장하고 탭·페이지·워커를 구분한다', async () => {
  const h = harness()
  for (let i = 1; i <= 4; i++) await h.shown('질문' + i)
  assert.deepEqual(h.saved.get('sm_talk_1').history.map(item => item.question), ['질문2', '질문3', '질문4'])
  const restarted = h.create()
  await restarted.ask({ question: '이어 질문', tabId: 2 }, sender(1, '새 페이지'))
  assert.equal(h.calls.at(-1)[1].history.length, 3)
  await restarted.ask({ question: '다른 탭', tabId: 1 }, sender(2))
  assert.deepEqual(h.calls.at(-1)[1].history, [])
  assert.equal(h.saved.has('sm_talk_2'), false)
  assert.equal((await restarted.ask({ question: '탭 위조', tabId: 1 }, {})).error, '질문할 탭을 확인해 주세요.')
})

test('마지막 표시 이후 10분 경계에서 만료되고 저장소에서도 지운다', async () => {
  const h = harness()
  await h.shown('처음')
  h.tick(599999)
  await h.talk.ask({ question: '표시하지 않음' }, sender())
  assert.equal(h.calls.at(-1)[1].history.length, 1)
  h.tick(1)
  await h.talk.ask({ question: '새 대화' }, sender())
  assert.deepEqual(h.calls.at(-1)[1].history, [])
  assert.equal(h.saved.size, 0)
})

test('새 질문보다 늦게 온 답변과 숨긴 답변은 기억하지 않는다', async () => {
  const h = harness()
  const late = deferred(), entered = deferred()
  h.reply(() => { entered.resolve(); return late.promise })
  const old = h.talk.ask({ question: '이전' }, sender())
  await entered.promise
  h.reply(async () => response('새 답'))
  await h.shown('새 질문')
  late.resolve(response('늦은 답'))
  assert.deepEqual(await old, { cancelled: true })
  const hidden = await h.talk.ask({ question: '숨긴 질문' }, sender())
  h.talk.cancel(sender())
  assert.equal((await h.talk.acknowledge({ displayedAnswer: hidden.talkId }, sender())).ok, false)
  assert.deepEqual(h.saved.get('sm_talk_1').history, [{ question: '새 질문', answer: '새 답' }])
})

test('표시 확인은 해당 문서에서 한 번만 받고 이전 문서의 취소는 새 문서에 영향을 주지 않는다', async () => {
  const h = harness()
  const result = await h.talk.ask({ question: '질문' }, sender(1, '새 문서'))
  h.talk.cancel(sender(1, '이전 문서'))
  assert.equal((await h.talk.acknowledge({ displayedAnswer: result.talkId }, sender(2, '새 문서'))).ok, false)
  assert.equal((await h.talk.acknowledge({ displayedAnswer: result.talkId }, sender(1, '다른 문서'))).ok, false)
  assert.equal((await h.talk.acknowledge({ displayedAnswer: result.talkId }, sender(1, '새 문서'))).ok, true)
  assert.equal((await h.talk.acknowledge({ displayedAnswer: result.talkId }, sender(1, '새 문서'))).ok, false)
})

test('실패·빈 답변을 저장하지 않고 저장소 읽기·쓰기 실패에도 답변은 전달한다', async () => {
  const h = harness()
  for (const reply of [async () => ({ ok: false, json: async () => ({ detail: '실패' }) }),
    async () => response(''), async () => { throw Error('연결 실패') }]) {
    h.reply(reply)
    assert.ok((await h.talk.ask({ question: '질문' }, sender())).error)
  }
  assert.equal(h.saved.size, 0)
  h.storage.get = h.storage.set = h.storage.remove = async () => { throw Error('저장소 실패') }
  h.reply(async () => response('읽을 답변'))
  const result = await h.talk.ask({ question: '질문' }, sender(2))
  assert.equal(result.data.answer, '읽을 답변')
  assert.equal((await h.talk.acknowledge({ displayedAnswer: result.talkId }, sender(2))).ok, true)
})

test('연결 종료·새 QR·탭 닫기·서버 만료는 기억과 늦은 응답을 함께 지운다', async () => {
  for (const ending of ['close', 'create', 'tab', 'expired']) {
    const h = harness()
    const phone = createPhonePairHandler(h.storage, async (_path, options) => options.method === 'GET'
      ? { ok: false, status: 410, json: async () => ({}) }
      : { ok: true, json: async () => ({ id: 7 }) }, async () => {}, tab => h.talk.clear(tab))
    await phone.handle({ action: 'create' }, sender())
    await h.shown('기억할 질문')
    await h.shown('다른 탭 질문', sender(2))
    const late = deferred(), entered = deferred()
    h.reply(() => { entered.resolve(); return late.promise })
    const pending = h.talk.ask({ question: '늦은 질문' }, sender())
    await entered.promise
    if (ending === 'tab') await phone.removeTab(1)
    else await phone.handle({ action: ending === 'expired' ? 'poll' : ending, id: 7 }, sender())
    late.resolve(response('늦은 답변'))
    assert.deepEqual(await pending, { cancelled: true })
    assert.equal(h.saved.has('sm_talk_1'), false)
    assert.equal(h.saved.has('sm_talk_2'), true)
  }
})

test('표시 저장 중에 지워도 늦은 저장이 기억을 되살리지 않는다', async () => {
  const h = harness()
  const entered = deferred(), writing = deferred()
  const original = h.storage.set
  h.storage.set = async entries => { entered.resolve(); await writing.promise; await original(entries) }
  const result = await h.talk.ask({ question: '질문' }, sender())
  const ack = h.talk.acknowledge({ displayedAnswer: result.talkId }, sender())
  await entered.promise
  const clearing = h.talk.clear(1)
  writing.resolve()
  await Promise.all([ack, clearing])
  assert.equal(h.saved.size, 0)
})
