import test from 'node:test'
import assert from 'node:assert/strict'
import { JSDOM } from 'jsdom'
import { runCommand } from './executor.js'
import { needsConfirm } from './confirm.js'
import { MESSAGE_TYPES } from '../shared/messages.js'
import { observePage } from './collect/observe.js'

function setup(t, html) {
  const dom = new JSDOM(html, { url: 'https://example.test/' })
  t.after(() => dom.window.close())
  dom.window.Element.prototype.getClientRects = () => [{ width: 100, height: 40, left: 0, top: 0 }]
  const doc = dom.window.document
  let refreshes = 0
  return { doc, refresh: () => { refreshes++ }, get refreshes() { return refreshes } }
}

test('OPEN은 id·현재 번호의 대상을 한 번 누른다', async t => {
  const ctx = setup(t, '<button data-sm-id="a1">안내 보기</button>')
  const button = ctx.doc.querySelector('button')
  let clicks = 0
  let scrolls = 0
  button.onclick = () => clicks++
  button.scrollIntoView = () => scrolls++
  ctx.resolveNumber = no => no === 3 ? 'a1' : undefined
  for (const target of ['a1', '3', '3번']) assert.equal((await runCommand({ action: 'OPEN', target }, ctx)).ok, true)
  assert.equal(clicks, 3)
  assert.equal(scrolls, 3)
})

test('없는·숨은·비활성 대상은 누르지 않고 다시 수집한다', async t => {
  const ctx = setup(t, '<button data-sm-id="a1" disabled>보기</button><div hidden><button data-sm-id="a2">보기</button></div><button data-sm-id="a3" aria-disabled="true">보기</button>')
  let clicks = 0
  ctx.doc.addEventListener('click', () => clicks++)
  for (const target of ['missing', 'a1', 'a2', 'a3']) assert.equal((await runCommand({ action: 'OPEN', target }, ctx)).ok, false)
  assert.equal(clicks, 0)
  assert.equal(ctx.refreshes, 4)
})

test('위험 버튼은 확인 후 한 번 실행하고 검색·로그인은 확인하지 않는다', async t => {
  const ctx = setup(t, '<form><input type="password"><button data-sm-id="a1">주문하기</button><button data-sm-id="a2">삭제</button><button data-sm-id="a3">검색</button><button data-sm-id="a4">로그인</button><button data-sm-id="a5">계속</button></form>')
  ctx.doc.querySelector('form').addEventListener('submit', event => event.preventDefault())
  let clicks = 0
  ctx.doc.addEventListener('click', () => clicks++)
  for (const target of ['a1', 'a2']) {
    const command = { action: 'OPEN', target }
    assert.equal((await runCommand(command, ctx)).needsConfirm, true)
    assert.equal(clicks, target === 'a1' ? 0 : 1)
    assert.equal((await runCommand(command, { ...ctx, confirmed: true })).ok, true)
  }
  for (const target of ['a3', 'a4']) assert.equal((await runCommand({ action: 'OPEN', target }, ctx)).ok, true)
  assert.equal(clicks, 4)
  assert.equal(needsConfirm(ctx.doc.querySelector('[data-sm-id="a5"]')), true)
})

test('SEARCH는 값·이벤트·폼 제출 순서를 지킨다', async t => {
  const ctx = setup(t, '<form><input data-sm-id="i1" type="search"><button>검색</button></form>')
  const input = ctx.doc.querySelector('input')
  const calls = []
  input.addEventListener('input', () => calls.push(['input', input.value]))
  input.addEventListener('change', () => calls.push(['change', input.value]))
  input.form.requestSubmit = () => calls.push(['submit', input.value])
  const result = await runCommand({ action: 'SEARCH', input: 'i1', query: '도서관' }, ctx)
  assert.equal(result.ok, true)
  assert.deepEqual(calls, [['input', '도서관'], ['change', '도서관'], ['submit', '도서관']])
})

test('SEARCH는 비밀번호·카드·주민·계좌 칸의 값에 접근하지 않는다', async t => {
  const ctx = setup(t, '<input data-sm-id="i1" type="password"><input data-sm-id="i2" autocomplete="section-pay cc-number"><input data-sm-id="i3" name="주민번호"><label>계좌번호<input data-sm-id="i4"></label>')
  for (const input of ctx.doc.querySelectorAll('input')) {
    Object.defineProperty(input, 'value', { get() { assert.fail('민감값을 읽으면 안 됩니다') }, set() { assert.fail('민감값을 쓰면 안 됩니다') } })
    assert.match((await runCommand({ action: 'SEARCH', input: input.dataset.smId, query: '금지' }, ctx)).message, /직접 입력/)
    assert.equal((await runCommand({ action: 'READ', target: input.dataset.smId }, ctx)).ok, false)
  }
})

test('폼 없는 검색은 수집된 제출 버튼 또는 Enter를 사용하고 위험 제출은 확인한다', async t => {
  const ctx = setup(t, '<input data-sm-id="i1"><button data-sm-id="a1">검색</button>')
  const input = ctx.doc.querySelector('input')
  const button = ctx.doc.querySelector('button')
  let clicks = 0
  button.onclick = () => clicks++
  ctx.getInput = () => ({ submit_id: 'a1' })
  const command = { action: 'SEARCH', input: 'i1', query: '책' }
  await runCommand(command, ctx)
  assert.equal(clicks, 1)
  button.textContent = '주문하기'
  assert.equal((await runCommand(command, ctx)).needsConfirm, true)
  assert.equal(clicks, 1)
  delete ctx.getInput
  const keys = []
  input.addEventListener('keydown', event => keys.push(event.key))
  await runCommand(command, ctx)
  assert.deepEqual(keys, ['Enter'])
})

test('READ는 보이는 텍스트만 가려서 SPEAK로 보내고 입력값은 읽지 않는다', async t => {
  const ctx = setup(t, '<div data-sm-id="b1">안내 <span hidden>숨은 글</span><input type="password" value="절대비밀"><span>user@example.com</span></div>')
  const sent = []
  ctx.sendMessage = async (...args) => sent.push(args)
  assert.equal((await runCommand({ action: 'READ', target: 'b1' }, ctx)).ok, true)
  assert.equal(sent[0][0], MESSAGE_TYPES.SPEAK)
  assert.match(sent[0][1].text, /안내/)
  assert.doesNotMatch(sent[0][1].text, /숨은 글|절대비밀|user@example/)
})

test('ZOOM·MODE·BACK·SCROLL·HELP·SUMMARIZE는 화면 제어와 연결된다', async t => {
  const ctx = setup(t, '')
  const calls = []
  Object.assign(ctx, {
    openOverlay: () => calls.push('open'), closeOverlay: () => calls.push('close'),
    zoom: direction => calls.push(direction), backToHome: () => { calls.push('home'); return true },
    isOverlayOpen: () => true, getScrollContainer: () => ({ clientHeight: 1000, scrollBy: value => calls.push(value.top) }),
    summarize: () => calls.push('summary'),
  })
  for (const command of [{ action: 'ZOOM', direction: 'in' }, { action: 'MODE', value: 'easy' }, { action: 'MODE', value: 'badge' }, { action: 'MODE', value: 'off' }, { action: 'BACK' }, { action: 'SCROLL', direction: 'up' }, { action: 'HELP' }, { action: 'SUMMARIZE' }]) assert.equal((await runCommand(command, ctx)).ok, true)
  assert.deepEqual(calls, ['in', 'open', 'close', 'home', -800, 'open', 'summary'])
  ctx.backToHome = () => false
  ctx.doc.defaultView.history.back = () => calls.push('history')
  await runCommand({ action: 'BACK' }, ctx)
  assert.equal(calls.at(-1), 'history')
  ctx.isOverlayOpen = () => false
  ctx.doc.defaultView.scrollBy = value => calls.push(value.top)
  await runCommand({ action: 'SCROLL', direction: 'down' }, ctx)
  assert.equal(calls.at(-1), ctx.doc.defaultView.innerHeight * 0.8)
})

test('잘못된 명령·UNKNOWN과 실행 로그의 개인정보 제외', async t => {
  const ctx = setup(t, '<form><input data-sm-id="i1"><button data-sm-id="a1">특별한버튼이름</button></form>')
  ctx.doc.querySelector('form').requestSubmit = () => {}
  const logs = []
  const original = console.info
  console.info = (...args) => logs.push(args)
  try {
    assert.equal((await runCommand({ action: 'SCROLL', direction: 'sideways' }, ctx)).ok, false)
    assert.equal((await runCommand({ action: 'UNKNOWN', reply: '다시 말해 주세요' }, ctx)).message, '다시 말해 주세요')
    await runCommand({ action: 'SEARCH', input: 'i1', query: '특별한검색문장' }, ctx)
    assert.doesNotMatch(JSON.stringify(logs), /특별한버튼이름|특별한검색문장/)
  } finally { console.info = original }
})

test('실제 탭 클릭으로 주소 없이 본문이 바뀌어도 기존 감시기가 갱신한다', async t => {
  const ctx = setup(t, '<button data-sm-id="a1">스포츠</button><p>뉴스</p>')
  const changed = new Promise(resolve => {
    const stop = observePage(ctx.doc, () => { stop(); resolve() }, { delay: 0 })
    t.after(stop)
  })
  ctx.doc.querySelector('button').onclick = () => { ctx.doc.querySelector('p').textContent = '스포츠 기사' }
  await runCommand({ action: 'OPEN', target: 'a1' }, ctx)
  await changed
  assert.equal(ctx.doc.location.href, 'https://example.test/')
  assert.equal(ctx.doc.querySelector('p').textContent, '스포츠 기사')
})

test('긴 기사 제목 링크는 위험 단어가 있어도 확인 없이, 짧은 구매 링크는 확인한다', async t => {
  const ctx = setup(t, '<a href="/news/1" data-sm-id="a1">국회, 개인정보 보호 법안 제출…다음 주 표결</a><a href="/cart" data-sm-id="a2">구매하기</a>')
  let clicks = 0
  ctx.doc.addEventListener('click', event => { event.preventDefault(); clicks++ })
  assert.equal((await runCommand({ action: 'OPEN', target: 'a1' }, ctx)).ok, true)
  assert.equal(clicks, 1)
  assert.equal((await runCommand({ action: 'OPEN', target: 'a2' }, ctx)).needsConfirm, true)
  assert.equal(clicks, 1)
})

test('폼 안의 검색 버튼이 아이콘뿐이라 안 보여도 폼을 제출한다', async t => {
  const ctx = setup(t, '<form><input data-sm-id="i1" type="search"><button type="submit" data-sm-id="a1">검색</button></form>')
  const button = ctx.doc.querySelector('button')
  button.getClientRects = () => []
  let submits = 0
  ctx.doc.querySelector('form').addEventListener('submit', event => { event.preventDefault(); submits++ })
  const result = await runCommand({ action: 'SEARCH', input: 'i1', query: '날씨' }, ctx)
  assert.equal(result.ok, true)
  assert.equal(submits, 1)
  assert.equal(ctx.doc.querySelector('input').value, '날씨')
})

test('T-29 사라진 버튼은 같은 주소 → 같은 글자·구역 → 기억한 https 주소 순서로 다시 찾는다', async t => {
  const ctx = setup(t, '<section><h2>증시</h2><a href="https://example.test/stock/dow">다우존스 49,799</a></section>'
    + '<section><h2>서비스</h2><button type="button">지도</button></section>')
  const clicks = []
  ctx.doc.addEventListener('click', event => { event.preventDefault(); clicks.push(event.target.textContent) })
  const assigned = []
  ctx.location = { assign: href => assigned.push(href) }
  ctx.actionMemory = {
    gone1: { label: '코스피 5,197', href: 'https://example.test/stock/dow', section: '증시' },
    gone2: { label: '지도', href: '', section: '서비스' },
    gone3: { label: '사라진 기사', href: 'https://example.test/story/7', section: '뉴스' },
    gone4: { label: '위험 주소', href: 'javascript:alert(1)', section: '' },
  }
  assert.equal((await runCommand({ action: 'OPEN', target: 'gone1' }, ctx)).ok, true)
  assert.equal((await runCommand({ action: 'OPEN', target: 'gone2' }, ctx)).ok, true)
  assert.deepEqual(clicks, ['다우존스 49,799', '지도'])
  assert.equal((await runCommand({ action: 'OPEN', target: 'gone3' }, ctx)).ok, true)
  assert.deepEqual(assigned, ['https://example.test/story/7'])
  const blocked = await runCommand({ action: 'OPEN', target: 'gone4' }, ctx)
  assert.equal(blocked.ok, false)
  assert.match(blocked.message, /찾지 못했어요/)
  assert.deepEqual(assigned, ['https://example.test/story/7'], 'javascript: 주소로는 이동하지 않는다')
  const unknown = await runCommand({ action: 'OPEN', target: 'gone5' }, ctx)
  assert.equal(unknown.ok, false)
})

test('T-29 다시 찾은 버튼·주소 이동도 결제 같은 위험 글자면 확인 카드를 거친다', async t => {
  const ctx = setup(t, '<button type="button">결제하기</button>')
  let clicks = 0
  ctx.doc.querySelector('button').onclick = () => clicks++
  const assigned = []
  ctx.location = { assign: href => assigned.push(href) }
  ctx.actionMemory = {
    pay: { label: '결제하기', href: '', section: '' },
    payLink: { label: '결제하기', href: 'https://example.test/pay', section: '' },
  }
  const pending = await runCommand({ action: 'OPEN', target: 'pay' }, ctx)
  assert.equal(pending.needsConfirm, true)
  assert.equal(clicks, 0)
  ctx.doc.querySelector('button').remove()
  const link = await runCommand({ action: 'OPEN', target: 'payLink' }, ctx)
  assert.equal(link.needsConfirm, true)
  assert.deepEqual(assigned, [])
})

test('T-33 같은 ID의 주소가 바뀌면 원래 주소 링크를 누르고, 없으면 기억한 주소로 이동한다', async t => {
  const ctx = setup(t, '<a data-sm-id="a1" href="/story/old">원래 기사</a><a href="/story/old">다른 위치의 원래 기사</a>')
  const [reused, alternative] = ctx.doc.querySelectorAll('a')
  ctx.actionMemory = { a1: { label: reused.textContent, href: reused.href, section: '' } }
  reused.href = '/story/new'
  // 제목까지 같아도 주소가 바뀐 요소를 글자 재탐색으로 다시 선택하면 안 된다.
  const clicks = []
  const assigned = []
  ctx.doc.addEventListener('click', event => { event.preventDefault(); clicks.push(event.target) })
  ctx.location = { assign: href => assigned.push(href) }
  const command = { action: 'OPEN', target: 'a1' }
  assert.equal((await runCommand(command, ctx)).ok, true)
  assert.deepEqual(clicks, [alternative])
  assert.deepEqual(assigned, [])
  alternative.remove()
  assert.equal((await runCommand(command, ctx)).ok, true)
  assert.deepEqual(clicks, [alternative])
  assert.deepEqual(assigned, ['https://example.test/story/old'])
})

test('T-33 주소 없는 버튼·무동작 탭의 ID가 기사 링크로 바뀌면 누르지 않는다', async t => {
  for (const href of ['', 'javascript:;']) {
    const ctx = setup(t, '<a data-sm-id="a1" href="/story/new">스포츠</a>')
    ctx.actionMemory = { a1: { label: '스포츠', href, section: '' } }
    let clicks = 0
    ctx.doc.addEventListener('click', event => { event.preventDefault(); clicks++ })
    ctx.location = { assign: () => assert.fail('새 기사로 이동하면 안 됩니다') }
    assert.equal((await runCommand({ action: 'OPEN', target: 'a1' }, ctx)).ok, false)
    assert.equal(clicks, 0)
    assert.equal(ctx.refreshes, 1)
  }
})

test('T-33 여러 탭이 javascript:;·# 주소를 함께 써도 다른 탭을 누르지 않고 이름으로 찾는다', async t => {
  for (const href of ['javascript:;', '#']) {
    const ctx = setup(t, `<section><h2>소식</h2><a href="${href}">뉴스</a><a data-sm-id="a1" href="${href}">많이 본</a></section>`)
    const [news, popular] = ctx.doc.querySelectorAll('a')
    ctx.actionMemory = { a1: { label: '많이 본', href: popular.href, section: '소식' } }
    popular.removeAttribute('data-sm-id')
    const clicks = []
    ctx.doc.addEventListener('click', event => { event.preventDefault(); clicks.push(event.target) })
    ctx.location = { assign: () => assert.fail('이동하면 안 됩니다') }
    assert.equal((await runCommand({ action: 'OPEN', target: 'a1' }, ctx)).ok, true)
    assert.deepEqual(clicks, [popular])
    assert.ok(!clicks.includes(news))
  }
})

test('T-33 링크였던 ID가 버튼으로 바뀌면 같은 글자·구역의 다른 버튼을 먼저 찾는다', async t => {
  const ctx = setup(t, '<section><h2>서비스</h2><button data-sm-id="a1">지도</button><button>지도</button></section>'
    + '<section><h2>다른 구역</h2><button>지도</button></section>')
  ctx.actionMemory = { a1: { label: '지도', href: 'https://example.test/map', section: '서비스' } }
  const buttons = ctx.doc.querySelectorAll('button')
  const clicks = []
  const assigned = []
  ctx.doc.addEventListener('click', event => clicks.push(event.target))
  ctx.location = { assign: href => assigned.push(href) }
  const command = { action: 'OPEN', target: 'a1' }
  assert.equal((await runCommand(command, ctx)).ok, true)
  assert.deepEqual(clicks, [buttons[1]])
  buttons[1].remove()
  assert.equal((await runCommand(command, ctx)).ok, true)
  assert.deepEqual(clicks, [buttons[1]])
  assert.deepEqual(assigned, ['https://example.test/map'])
})

test('T-33 같은 주소·주소 없는 버튼의 글자 변경·기억 없는 ID는 그대로 누른다', async t => {
  const ctx = setup(t, '<a data-sm-id="a1" href="/story">바뀐 제목</a><button data-sm-id="a2">좋아요 2</button>'
    + '<a data-sm-id="a3" href="/unknown">기억 없는 링크</a>')
  ctx.actionMemory = {
    a1: { label: '처음 제목', href: 'https://example.test/story', section: '' },
    a2: { label: '좋아요 1', href: '', section: '' },
  }
  const clicks = []
  ctx.doc.addEventListener('click', event => { event.preventDefault(); clicks.push(event.target.dataset.smId) })
  for (const target of ['a1', 'a2', 'a3']) assert.equal((await runCommand({ action: 'OPEN', target }, ctx)).ok, true)
  assert.deepEqual(clicks, ['a1', 'a2', 'a3'])
})

test('T-33 바뀐 링크의 주소 복구도 위험 글자 확인과 confirmGuard를 유지한다', async t => {
  const ctx = setup(t, '<a data-sm-id="a1" href="/other">안내</a>')
  ctx.actionMemory = { a1: { label: '결제하기', href: 'https://example.test/pay', section: '' } }
  const assigned = []
  ctx.location = { assign: href => assigned.push(href) }
  const command = { action: 'OPEN', target: 'a1' }
  const pending = await runCommand(command, ctx)
  assert.equal(pending.needsConfirm, true)
  assert.deepEqual(assigned, [])
  ctx.actionMemory.a1.href = 'https://example.test/changed-pay'
  assert.equal((await runCommand(command, { ...ctx, confirmed: true, confirmGuard: pending.confirmGuard })).ok, false)
  assert.deepEqual(assigned, [])
  const next = await runCommand(command, ctx)
  assert.equal((await runCommand(command, { ...ctx, confirmed: true, confirmGuard: next.confirmGuard })).ok, true)
  assert.deepEqual(assigned, ['https://example.test/changed-pay'])
})

test('T-33 READ는 다시 찾은 링크를 읽고 기억한 주소로 직접 이동하지 않는다', async t => {
  const ctx = setup(t, '<a data-sm-id="a1" href="/new">새 기사</a><a href="/old">원래 기사</a>')
  ctx.actionMemory = { a1: { label: '원래 기사', href: 'https://example.test/old', section: '' } }
  const sent = []
  ctx.sendMessage = async (...args) => sent.push(args)
  ctx.location = { assign: () => assert.fail('READ는 주소로 이동하지 않습니다') }
  ctx.doc.addEventListener('click', () => assert.fail('READ는 링크를 누르지 않습니다'))
  const command = { action: 'READ', target: 'a1' }
  assert.equal((await runCommand(command, ctx)).ok, true)
  assert.deepEqual(sent, [[MESSAGE_TYPES.SPEAK, { text: '원래 기사' }]])
  ctx.doc.querySelector('a[href="/old"]').remove()
  assert.equal((await runCommand(command, ctx)).ok, false)
  assert.equal(sent.length, 1)
  assert.equal(ctx.refreshes, 1)
})
