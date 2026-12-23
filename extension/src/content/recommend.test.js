import test from 'node:test'
import assert from 'node:assert/strict'
import { JSDOM } from 'jsdom'
import { actionLogPayload, recommendationPayload, createRecommendationClient,
  recommendedCommand, isRecommendedCommand, numberRecommendations } from './recommend.js'
import { toServerTopic } from './collect/topic.js'
import { MESSAGE_TYPES } from '../shared/messages.js'

test('T-35 캐시 기사는 기억한 이름과 소속 탭 주제로 기록하며 기사 주소는 보내지 않는다', t => {
  const { model, meta, doc, location } = page(t)
  const id = 'cached:tab-news:0'
  meta.tabItems = { 'tab-news': [{ id, title: '' }] }
  meta.actionMemory = { [id]: { label: '마을의 새로운 소식', href: 'https://article.test/private?secret=1' } }
  meta.widgets = [{ topic: 'news', tabIds: ['tab-news'] }]
  meta.sections = [{ topic: 'sports', actionIds: ['tab-news'], tabIds: ['tab-news'] }]
  const command = { action: 'OPEN', target: id }
  const payload = () => actionLogPayload(command, model, meta, doc, location, true)
  assert.deepEqual(payload(), { url: 'https://example.test/service', action_label: '마을의 새로운 소식',
    topic: 'news', was_recommended: true })
  meta.widgets = []
  assert.equal(payload().topic, 'sports')
  meta.sections = []
  assert.equal(payload().topic, '')
  meta.actionMemory[id].label = '문의 reader@example.test'
  assert.doesNotMatch(payload().action_label, /reader@example/)
  meta.actionMemory[id].label = '가'.repeat(120)
  assert.equal(payload().action_label.length, 100)
  for (const label of ['', '비밀번호:비밀값', '카드번호:1111222233334444']) {
    meta.actionMemory[id].label = label
    assert.equal(payload(), null)
  }
  meta.actionMemory[id].label = '정상 기사'
  assert.equal(actionLogPayload({ action: 'READ', target: id }, model, meta, doc, location), null)
  delete meta.actionMemory[id]
  assert.equal(payload(), null)
  meta.actionMemory[id] = { label: '목록에 없는 기억' }
  meta.tabItems = {}
  assert.equal(payload(), null)
  meta.tabItems = { 'tab-news': [{ id: 'unknown' }] }
  meta.actionMemory.unknown = { label: '캐시가 아닌 ID' }
  assert.equal(actionLogPayload({ action: 'OPEN', target: 'unknown' }, model, meta, doc, location), null)
})

function page(t) {
  const dom = new JSDOM('<button data-sm-id="a1">조회</button><a data-sm-id="n1">연예</a>'
    + '<input data-sm-id="a2" value="서버로 보내면 안 됨"><textarea data-sm-id="a3">비밀 내용</textarea>'
    + '<select data-sm-id="a4"><option>선택값</option></select>'
    + '<button data-sm-id="a5" autocomplete="cc-number">비밀 입력</button>',
  { url: 'https://example.test/service?secret=hidden#private' })
  t.after(() => dom.window.close())
  const actions = Array.from({ length: 5 }, (_, i) => ({ id: `a${i + 1}`, no: i + 1, kind: 'button', label: '조회' }))
  const model = { actions, nav: [{ id: 'n1', label: '연예' }], inputs: [] }
  const meta = { widgets: [{ topic: 'stock', items: [{ id: 'a1' }] }], sections: [{ topic: 'enter', actionIds: ['n1'] }] }
  return { dom, doc: dom.window.document, location: dom.window.location, model, meta }
}

test('서버 14개 주제와 별칭을 맞추고 지원하지 않는 단어는 비운다', () => {
  for (const topic of ['news', 'sports', 'entertainment', 'finance', 'shopping', 'blog', 'weather',
    'map', 'mail', 'community', 'government', 'health', 'travel', 'food']) assert.equal(toServerTopic(topic), topic)
  for (const [key, value] of Object.entries({ entertain: 'entertainment', enter: 'entertainment', star: 'entertainment',
    stock: 'finance', shop: 'shopping', store: 'shopping', cafe: 'community' })) assert.equal(toServerTopic(key), value)
  for (const key of ['music', 'job', '', undefined, 'toString']) assert.equal(toServerTopic(key), '')
})

test('OPEN 기록은 원래 라벨·주제를 사용하고 주소에서 쿼리·해시를 뺀다', t => {
  const { model, meta, doc, location } = page(t)
  assert.deepEqual(actionLogPayload({ action: 'OPEN', target: 'a1' }, model, meta, doc, location, true), {
    url: 'https://example.test/service', action_label: '조회', topic: 'finance', was_recommended: true,
  })
  assert.equal(actionLogPayload({ action: 'OPEN', target: 'n1' }, model, meta, doc, location).topic, 'entertainment')
  assert.equal(actionLogPayload({ action: 'OPEN', target: 'n1' }, model, {}, doc, location).topic, '')
  model.actions[0].label = '가'.repeat(120)
  assert.equal(actionLogPayload({ action: 'OPEN', target: 'a1' }, model, meta, doc, location).action_label.length, 100)
  for (const target of ['a2', 'a3', 'a4', 'a5', '없음']) {
    assert.equal(actionLogPayload({ action: 'OPEN', target }, model, meta, doc, location), null)
  }
  for (const action of ['READ', 'SEARCH', 'SCROLL']) {
    assert.equal(actionLogPayload({ action, target: 'a1' }, model, meta, doc, location), null)
  }
  for (const label of ['비밀번호:비밀값', '카드번호:1111222233334444']) {
    model.actions[0].label = label
    assert.equal(actionLogPayload({ action: 'OPEN', target: 'a1' }, model, meta, doc, location), null)
  }
})

test('성공한 OPEN만 기록하고 확인 대기·취소·실패는 기록하지 않는다', async t => {
  const { model, meta, doc, location } = page(t)
  const sent = []
  const client = createRecommendationClient({ doc, location, send: (...args) => { sent.push(args) } })
  const payload = actionLogPayload({ action: 'OPEN', target: 'a1' }, model, meta, doc, location)
  client.log(payload, { ok: false, needsConfirm: true })
  client.log(payload, { ok: false })
  client.log(null, { ok: true })
  await Promise.resolve()
  assert.equal(sent.length, 0)
  client.log(payload, { ok: true })
  await Promise.resolve()
  assert.deepEqual(sent, [[MESSAGE_TYPES.ACTION_LOG, payload]])
  const failing = createRecommendationClient({ doc, location, send: async () => { throw new Error('연결 실패') } })
  failing.log(payload, { ok: true })
  await new Promise(resolve => setImmediate(resolve))
  const star = recommendedCommand('a1')
  assert.deepEqual(star, { action: 'OPEN', target: 'a1' })
  assert.equal(isRecommendedCommand(star), true)
  assert.equal(isRecommendedCommand({ action: 'OPEN', target: 'a1' }), false)
})

test('추천 후보는 짧은 링크·버튼 최대 200개이며 입력값·본문·추가 속성을 보내지 않는다', t => {
  const { model, doc, location } = page(t)
  model.actions[0].value = '보내지 않을 값'
  model.actions[0].text = '보내지 않을 본문'
  assert.deepEqual(recommendationPayload(model, doc, location), {
    url: 'https://example.test/service', actions: [{ id: 'a1', no: 1, label: '조회', kind: 'button' }],
  })
  model.actions[0].kind = 'link'
  model.actions[0].label = '길고 긴 기사 제목'.repeat(5)
  assert.equal(recommendationPayload(model, doc, location).actions.length, 0)
  model.actions[0].kind = 'button'
  assert.equal(recommendationPayload(model, doc, location).actions.length, 1)
  model.actions = Array.from({ length: 205 }, (_, i) => {
    const el = doc.createElement('button')
    el.dataset.smId = `b${i}`
    doc.body.append(el)
    return { id: `b${i}`, no: i + 1, label: '조회', kind: 'button' }
  })
  assert.equal(recommendationPayload(model, doc, location).actions.length, 200)
})

test('위젯·구역 탭과 페이지·순위 넘김은 추천 요청에서 빼고 메일은 유지한다', async t => {
  const { model, doc, location } = page(t)
  const ids = ['tab', 'previous', 'next', 'rank-next', 'section-tab', 'mail']
  model.actions = ids.map((id, index) => {
    const element = doc.createElement('button')
    element.dataset.smId = id
    doc.body.append(element)
    return { id, no: index + 1, label: id === 'mail' ? '메일' : '뉴스', kind: 'button' }
  })
  const meta = {
    widgets: [{ tabIds: ['tab'], pager: { prevId: 'previous', nextId: 'next' } },
      { rank: { nextId: 'rank-next' } }, {}],
    sections: [{ tabIds: ['section-tab', 'tab'] }, {}],
  }
  const sent = []
  const state = { value: [] }
  const client = createRecommendationClient({ doc, location, items: state,
    send: async (type, payload) => {
      sent.push({ type, payload })
      return { ok: true, items: ids.map(id => ({ id, reason: '많이 쓰는 기능이에요' })) }
    } })
  await client.refresh(model)
  assert.equal(sent[0].payload.actions.length, ids.length)
  await client.refresh(model, meta)
  assert.equal(sent.length, 2, '메타 변경으로 후보가 바뀌면 캐시를 다시 사용하지 않는다')
  assert.equal(sent[1].type, MESSAGE_TYPES.RECOMMEND)
  assert.deepEqual(sent[1].payload.actions, [model.actions.at(-1)])
  assert.deepEqual(state.value.map(item => item.id), ['mail'])
  await client.refresh(model, meta)
  assert.equal(sent.length, 2, '같은 후보는 캐시를 재사용한다')
})

test('현재 후보만 표시하며 실패·빈 응답·늦은 응답은 화면을 비운다', async t => {
  const { model, doc, location } = page(t)
  const state = { value: [] }
  let finish
  let calls = 0
  const client = createRecommendationClient({ doc, location, items: state,
    send: () => { calls++; return new Promise(resolve => { finish = resolve }) } })
  const pending = client.refresh(model)
  client.refresh(model)
  await Promise.resolve()
  assert.equal(calls, 1)
  finish({ ok: true, items: [
    { id: 'a1', label: '서버 이름 대신 원래 이름', reason: '많이 눌렀어요' },
    { id: 'a1', reason: '중복' }, { id: 'a2', reason: '입력칸' }, { id: '없는 id', reason: '오래된 결과' },
  ] })
  await pending
  assert.deepEqual(state.value, [{ id: 'a1', label: '조회', reason: '많이 눌렀어요' }])
  client.clear()
  const old = client.refresh(model)
  await Promise.resolve()
  const oldFinish = finish
  location.hash = 'next'
  const fresh = client.refresh(model)
  await Promise.resolve()
  finish({ ok: false })
  await fresh
  oldFinish({ ok: true, items: [{ id: 'a1', reason: '늦은 결과' }] })
  await old
  assert.deepEqual(state.value, [])
  client.clear()
  const closing = client.refresh(model)
  await Promise.resolve()
  client.clear()
  finish({ ok: true, items: [{ id: 'a1', reason: '닫힌 화면' }] })
  await closing
  assert.deepEqual(state.value, [])
  for (const send of [async () => ({ ok: true, items: [] }), async () => { throw new Error('연결 실패') }]) {
    await createRecommendationClient({ doc, location, items: state, send }).refresh(model)
    assert.deepEqual(state.value, [])
  }
})

test('응답을 기다리는 사이 사라진 id를 버린다', async t => {
  const { model, doc, location } = page(t)
  const state = { value: [] }
  let finish
  const client = createRecommendationClient({ doc, location, items: state,
    send: () => new Promise(resolve => { finish = resolve }) })
  const pending = client.refresh(model)
  await Promise.resolve()
  model.actions = []
  finish({ ok: true, items: [{ id: 'a1', reason: '오래된 결과' }] })
  await pending
  assert.deepEqual(state.value, [])
})

test('T-31 검색창이 있으면 검색 기능·제출 버튼 추천만 제외하고 검색창 변경도 반영한다', async t => {
  const { model, doc, location } = page(t)
  const ids = ['search-function', 'search-submit', 'other-submit', 'mail']
  model.actions = ids.map(id => {
    const button = doc.createElement('button')
    button.dataset.smId = id
    doc.body.append(button)
    return { id, kind: 'button', label: id }
  })
  const state = { value: [] }
  const client = createRecommendationClient({ doc, location, items: state, send: async () => ({
    ok: true, items: ids.map(id => ({ id, reason: '자주 쓰는 기능이에요',
      function_type: id === 'search-function' ? 'search' : 'other' })),
  }) })
  const check = async expected => {
    await client.refresh(model)
    assert.deepEqual(state.value.map(item => item.id), expected)
  }
  await check(ids)
  model.inputs = [{ id: 'i1', kind: 'search', sensitive: false, submit_id: 'search-submit' },
    { id: 'i2', kind: 'search', submit_id: 'other-submit' }]
  await check(['mail'])
  model.inputs = [{ id: 'i1', kind: 'search', sensitive: true, submit_id: 'search-submit' }]
  await check(ids)
  model.inputs = [{ id: 'i1', kind: 'text', submit_id: 'search-submit' }]
  await check(ids)
  model.inputs = [{ id: 'i1', kind: 'search' }]
  await check(['search-submit', 'other-submit', 'mail'])
  model.inputs = []
  await check(ids)
})

test('추천은 같은 id의 현재 번호를 재사용하고 새 기능은 예약된 번호 뒤에 붙인다', () => {
  assert.deepEqual(numberRecommendations([{ id: 'a1' }, { id: 'a2' }], [
    { no: 1, kind: 'action', target: 'a1' }, { no: 2, kind: 'card', target: 'section' },
  ]), [{ id: 'a1', no: 1 }, { id: 'a2', no: 3 }])
})

test('T-29 날씨·증시·실시간 순위와 정보 구역 링크는 추천 후보에서 뺀다', t => {
  const { model, doc, location } = page(t)
  const ids = ['dow', 'kospi', 'weather', 'trend', 'info-link', 'map']
  model.actions = ids.map((id, index) => {
    const element = doc.createElement('a')
    element.dataset.smId = id
    doc.body.append(element)
    return { id, no: index + 1, label: id === 'map' ? '지도' : '정보', kind: 'link' }
  })
  const meta = {
    widgets: [
      { kind: 'stock', key: 'dow', sectionKey: 'dow', stock: [] },
      { kind: 'weather', key: 'weather', sectionKey: 'weather' },
      { kind: 'rank', key: 'trend', sectionKey: null, rank: { items: [{ id: 'trend' }] } },
    ],
    sections: [{ actionIds: ['dow', 'kospi'] }, { role: 'info', actionIds: ['info-link'] }, { actionIds: ['map'] }],
  }
  assert.deepEqual(recommendationPayload(model, doc, location, meta).actions.map(action => action.id), ['map'])
})

test('T-35 탭이 여러 개면 누른 탭 이름으로 주제를 정하고 순위 숫자 없는 제목을 기록한다', t => {
  const { model, meta, doc, location } = page(t)
  const tabs = { 'tab-n': ['뉴스 선택됨', 'news'], 'tab-s': ['스포츠', 'sports'], 'tab-e': ['연예', 'entertainment'],
    'tab-f': ['경제', 'finance'], 'tab-m': ['많이 본', ''] }
  model.actions = Object.entries(tabs).map(([id, [label]]) => ({ id, label }))
  meta.widgets = [{ topic: 'sports', tabIds: Object.keys(tabs) }]
  meta.sections = [{ topic: 'sports', actionIds: Object.keys(tabs) }]
  meta.tabItems = {}
  meta.actionMemory = {}
  for (const [tabId, [, topic]] of Object.entries(tabs)) {
    const id = `cached:${tabId}:0`
    meta.tabItems[tabId] = [{ id, title: '마을 소식' }]
    meta.actionMemory[id] = { label: '4 마을 소식', href: '' }
    const payload = actionLogPayload({ action: 'OPEN', target: id }, model, meta, doc, location)
    assert.equal(payload.action_label, '마을 소식')
    assert.equal(payload.topic, topic, tabId)
  }
})
