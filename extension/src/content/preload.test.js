import test from 'node:test'
import assert from 'node:assert/strict'
import { JSDOM } from 'jsdom'
import { preloadTabs, cacheSelectedTabs } from './preload.js'
import { resolveActionTarget } from './executor.js'
import { mockPseudoStyles, loadFixture } from './collect/fixture.js'
import { collectPage } from './collect/index.js'
import { readFile } from 'node:fs/promises'

function fixture(t, { groups = 1, tabs = 3, frozen = [], delay = 0 } = {}) {
  const dom = new JSDOM('<main></main>', { url: 'https://example.test/' })
  t.after(() => dom.window.close())
  const doc = dom.window.document
  mockPseudoStyles(dom.window)
  dom.window.Element.prototype.getBoundingClientRect = () => ({ width: 100, height: 40, left: 0, top: 0 })
  dom.window.Element.prototype.getClientRects = () => [{ width: 100, height: 40, left: 0, top: 0 }]
  const clicks = []
  const selected = Array(groups).fill(0)
  let time = 0
  const pending = []
  const render = (box, group, tab) => {
    box.querySelectorAll('button').forEach((button, i) => button.setAttribute('aria-selected', String(i === tab)))
    selected[group] = tab
    box.querySelector('ul').innerHTML = Array.from({ length: 4 }, (_, i) =>
      `<li><a data-sm-id="a${group}-${i}" href="/story/${group}/${tab}/${i}">${group}묶음 ${tab}탭 기사 ${i}</a></li>`).join('')
  }
  for (let group = 0; group < groups; group++) {
    const box = doc.createElement('section')
    box.innerHTML = `<div role="tablist">${Array.from({ length: tabs }, (_, i) =>
      `<button type="button" role="tab" data-sm-id="t${group}-${i}">분류 ${i}</button>`).join('')}</div><ul></ul>`
    box.querySelectorAll('button').forEach((button, i) => button.addEventListener('click', () => {
      clicks.push(button.dataset.smId)
      if (frozen.includes(i)) return
      if (delay) pending.push({ at: time + delay, run: () => render(box, group, i) })
      else render(box, group, i)
    }))
    render(box, group, 0)
    doc.querySelector('main').append(box)
  }
  const collect = async () => ({ model: {}, meta: {
    selectedTabs: selected.map((tab, group) => `t${group}-${tab}`),
    widgets: [...doc.querySelectorAll('section')].map((box, group) => ({ kind: 'list', key: `g${group}`,
      tabIds: [...box.querySelectorAll('[role="tab"]')].map(tab => tab.dataset.smId),
      items: [...box.querySelectorAll('a')].map(a => ({ id: a.dataset.smId, title: a.textContent })),
    })),
  } })
  const sleep = async ms => {
    time += ms
    for (const event of pending.splice(0)) {
      if (event.at <= time) event.run()
      else pending.push(event)
    }
  }
  return { doc, collect, clicks, selected, now: () => time, sleep }
}

test('세 탭의 기사를 저장하고 원래 탭을 복원한다. 같은 DOM ID도 서로 다른 저장 ID다', async t => {
  const env = fixture(t, { delay: 50 })
  const initial = await env.collect()
  const before = JSON.stringify(initial)
  const page = await preloadTabs(initial, env)
  assert.deepEqual(Object.keys(page.meta.tabItems), ['t0-0', 't0-1', 't0-2'])
  for (let i = 0; i < 3; i++) assert.match(page.meta.tabItems[`t0-${i}`][0].title, new RegExp(`${i}탭`))
  assert.equal(new Set(Object.values(page.meta.tabItems).flat().map(item => item.id)).size, 12)
  assert.deepEqual(env.selected, [0])
  assert.deepEqual(env.clicks, ['t0-1', 't0-2', 't0-0'])
  assert.equal(JSON.stringify(initial), before, '수집기 결과를 직접 바꾸지 않는다')
})

test('실제 수집기와 가상 포털의 탭 전환을 함께 실행한다', async t => {
  const doc = await loadFixture(t, 'easy-widgets')
  const tabs = [...doc.querySelectorAll('[role="tab"]')]
  const links = [...doc.querySelectorAll('.stories a')]
  const titles = links.map(link => link.textContent)
  const select = tab => {
    tabs.forEach((button, index) => button.setAttribute('aria-selected', String(index === tab)))
    links.forEach((link, i) => {
      link.href = `/tab/${tab}/story/${i}`
      link.lastChild.textContent = `${tabs[tab].textContent} 소식: ${titles[i]}`
    })
  }
  tabs.forEach((tab, i) => tab.addEventListener('click', () => select(i)))
  select(0)
  const initial = await collectPage({ doc })
  let time = 0
  const page = await preloadTabs(initial, { doc, now: () => time, sleep: async ms => { time += ms } })
  assert.equal(Object.keys(page.meta.tabItems).length, 3)
  tabs.forEach(tab => assert.ok(page.meta.tabItems[tab.dataset.smId].every(item => item.title.startsWith(tab.textContent))))
  assert.equal(tabs[0].getAttribute('aria-selected'), 'true')
  const item = page.meta.tabItems[tabs[1].dataset.smId][0]
  const memory = page.meta.actionMemory[item.id]
  assert.match(memory.href, /\/tab\/1\/story\/0$/)
  // 지금 화면은 처음 탭이라 같은 주소 링크가 없으면 기억한 주소로 이동한다.
  const target = resolveActionTarget(item.id, doc, memory)
  assert.equal(target.el?.href ?? target.href, memory.href)
  assert.deepEqual(Object.keys(page.model), Object.keys(initial.model), '공동 스키마에는 필드를 더하지 않는다')
})

test('가짜 시계: 바뀌지 않는 탭은 1000ms에 건너뛰고 전체 2000ms에서 멈춘다', async t => {
  const env = fixture(t, { tabs: 5, frozen: [1, 2, 3, 4] })
  const page = await preloadTabs(await env.collect(), env)
  assert.equal(env.now(), 2000)
  assert.deepEqual(env.clicks, ['t0-1', 't0-2', 't0-0'])
  assert.deepEqual(Object.keys(page.meta.tabItems), ['t0-0'])
  const skip = fixture(t, { frozen: [1] })
  const next = await preloadTabs(await skip.collect(), skip)
  assert.ok(next.meta.tabItems['t0-2'])
  assert.equal(next.meta.tabItems['t0-1'], undefined)
  assert.ok(skip.now() >= 1000 && skip.now() < 2000)
})

test('최대 세 묶음·묶음마다 여덟 탭만 읽는다', async t => {
  const env = fixture(t, { groups: 4, tabs: 10 })
  const page = await preloadTabs(await env.collect(), env)
  assert.equal(Object.keys(page.meta.tabItems).length, 24)
  assert.ok(env.clicks.every(id => /^t[0-2]-[0-7]$/.test(id)))
  assert.deepEqual(env.selected, [0, 0, 0, 0])
})

test('다른 페이지로 이동하는 링크 탭과 연결된 form 제출 버튼을 누르지 않는다', async t => {
  const env = fixture(t)
  const link = env.doc.createElement('a')
  link.setAttribute('role', 'tab')
  link.dataset.smId = 't0-1'
  link.href = '/different'
  link.textContent = '이동'
  let unsafeClicks = 0
  link.addEventListener('click', event => { unsafeClicks++; event.preventDefault() })
  env.doc.querySelector('[data-sm-id="t0-1"]').replaceWith(link)
  const form = env.doc.createElement('form')
  form.id = 'send'
  env.doc.body.append(form)
  const submit = env.doc.querySelector('[data-sm-id="t0-2"]')
  submit.type = 'submit'
  submit.setAttribute('form', 'send')
  const page = await preloadTabs(await env.collect(), env)
  assert.deepEqual(env.clicks, [])
  assert.equal(unsafeClicks, 0)
  assert.deepEqual(Object.keys(page.meta.tabItems), ['t0-0'])
})

test('닫기 신호에는 다음 탭을 읽지 않고 원래 선택만 복원한다', async t => {
  const env = fixture(t, { frozen: [1] })
  const controller = new AbortController()
  const sleep = env.sleep
  env.sleep = async ms => { await sleep(ms); controller.abort() }
  const page = await preloadTabs(await env.collect(), { ...env, signal: controller.signal })
  assert.deepEqual(env.clicks, ['t0-1', 't0-0'])
  assert.deepEqual(Object.keys(page.meta.tabItems), ['t0-0'])
})

test('주소가 바뀌면 복원 클릭도 하지 않고 멈춘다', async t => {
  const env = fixture(t, { frozen: [1] })
  env.sleep = async () => env.doc.defaultView.history.pushState({}, '', '/changed')
  await preloadTabs(await env.collect(), env)
  assert.deepEqual(env.clicks, ['t0-1'])
})

test('원래 선택을 모르는 묶음은 자동으로 누르지 않는다', async t => {
  const env = fixture(t)
  env.doc.querySelectorAll('button').forEach(button => button.removeAttribute('aria-selected'))
  const page = await env.collect()
  page.meta.selectedTabs = []
  await preloadTabs(page, env)
  assert.deepEqual(env.clicks, [])
})

test('저장 기사는 같은 주소 링크 → 기억한 주소 순서로 다시 찾는다', async t => {
  const env = fixture(t)
  const page = await preloadTabs(await env.collect(), env)
  const item = page.meta.tabItems['t0-1'][0]
  const memory = page.meta.actionMemory[item.id]
  // 원래 탭이 처음 탭으로 돌아가 있으면 기억한 주소로 이동한다.
  assert.equal(resolveActionTarget(item.id, env.doc, memory).href, memory.href)
  // 그 탭이 다시 보이면 같은 주소의 실제 링크를 누른다.
  env.doc.querySelector('[data-sm-id="t0-1"]').click()
  assert.equal(resolveActionTarget(item.id, env.doc, memory).el.dataset.smId, 'a0-0')
  assert.equal(resolveActionTarget(item.id, env.doc, { label: '사라진 기사', href: '', section: '' }), null)
})

test('명령 뒤 한 번 수집한 탭을 저장하면서 다른 탭 캐시를 보존한다', async t => {
  const env = fixture(t)
  const initial = await preloadTabs(await env.collect(), env)
  env.doc.querySelector('[data-sm-id="t0-2"]').click()
  const page = cacheSelectedTabs(await env.collect(), initial.meta, env.doc)
  assert.deepEqual(Object.keys(page.meta.tabItems), ['t0-0', 't0-1', 't0-2'])
  assert.match(page.meta.tabItems['t0-2'][0].title, /2탭/)
  assert.deepEqual(page.meta.tabItems['t0-1'], initial.meta.tabItems['t0-1'])
})

test('실제 content 진입점: DOM 변경은 무시하고 주소·명령·새로 고침만 한 번 반영한다', async t => {
  const env = fixture(t)
  t.mock.timers.enable({ apis: ['setTimeout', 'setInterval'] })
  let opened = false
  let ctx
  let reads = 0
  let preloads = 0
  const updates = []
  const bridge = {
    document: env.doc, location: env.doc.location,
    createHost: () => ({ menu: {}, overlay: {} }),
    mountOverlay: () => { opened = true }, unmountOverlay: () => { opened = false },
    isOverlayOpen: () => opened, updateOverlay: page => updates.push(page), updateOverlaySettings() {},
    runCommand: async command => ({ ok: true, command }),
    collectPage: async () => { reads++; return { model: { actions: [], inputs: [], nav: [] }, meta: { widgets: [] } } },
    preloadTabs: async page => { preloads++; return page }, cacheSelectedTabs: page => page,
    resolveCachedTarget: async () => null,
    mountMenu: (_container, value) => { ctx = value },
    MESSAGE_TYPES: {}, createMessage: () => ({}), receiveMessage() {}, validatePageModel: () => ({ ok: true }),
    getLabel: () => '', actionLogPayload: () => null, isRecommendedCommand: () => false,
    resolveRecommendedNumber: () => undefined,
    createRecommendationClient: () => ({ refresh() {}, log() {}, clear() {} }),
    // master에서 들어온 번호 표시·메뉴 설정·모드 기억(팀원 2)
    shallowRef: value => ({ value }), showBadges: () => ({ close() {} }), sendMessage: async () => ({}),
    window: { addEventListener() {} },
  }
  const key = '__screenmateT28Test'
  globalThis[key] = bridge
  t.after(() => { ctx?.closeOverlay(); delete globalThis[key] })
  const source = (await readFile(new URL('./index.js', import.meta.url), 'utf8'))
    .replace(/^import[\s\S]*?from '[^']+'\r?\n/gm, '')
  const code = `const { ${Object.keys(bridge).join(', ')} } = globalThis.${key};\n${source}`
  await import(`data:text/javascript;base64,${Buffer.from(code).toString('base64')}`)
  const settle = async () => { for (let i = 0; i < 20; i++) await Promise.resolve() }
  ctx.openOverlay()
  await settle()
  assert.equal(reads, 1)
  assert.equal(preloads, 1)
  assert.equal(updates.filter(Boolean).length, 1)
  env.doc.querySelector('a').textContent = '자동으로 바뀐 원래 페이지'
  env.doc.querySelector('section').className = 'changed'
  t.mock.timers.tick(1500)
  await settle()
  assert.equal(reads, 1)
  await ctx.runCommand({ action: 'OPEN', target: 'a0-0' })
  t.mock.timers.tick(499)
  await settle()
  assert.equal(reads, 1)
  t.mock.timers.tick(1)
  await settle()
  assert.equal(reads, 2)
  assert.equal(preloads, 1, '명령 뒤에는 미리 읽기를 반복하지 않는다')
  t.mock.timers.tick(1000)
  await settle()
  assert.equal(reads, 2)
  await ctx.runCommand.refresh()
  assert.equal(reads, 3)
  assert.equal(preloads, 2)
  env.doc.defaultView.history.pushState({}, '', '/new-address')
  t.mock.timers.tick(500)
  await settle()
  assert.equal(reads, 4)
  assert.equal(preloads, 3)
  await ctx.runCommand({ action: 'OPEN', target: 'a0-0' })
  ctx.closeOverlay()
  t.mock.timers.tick(1000)
  await settle()
  assert.equal(reads, 4, '닫으면 예약된 명령 후 수집도 취소한다')
  const revisions = updates.filter(Boolean).map(page => page.meta.revision)
  assert.deepEqual(revisions, [1, 2, 3, 4])
})

test('T-30 숨은 실시간 순위 줄은 rank:N으로 주소를 기억하고 다시 찾기로 연다', async t => {
  const env = fixture(t)
  const page = await env.collect()
  page.meta.widgets.push({ key: 'r', kind: 'rank', title: '실시간 트렌드', rank: { items: [
    { no: 1, text: '숨은 순위', id: null, href: 'https://example.test/trend/1' }, { no: 2, text: '주소 없음', id: null, href: '' }] } })
  const { meta } = (await import('./preload.js')).withActionMemory(page, env.doc)
  assert.deepEqual(meta.actionMemory['rank:1'], { label: '숨은 순위', href: 'https://example.test/trend/1', section: '실시간 트렌드' })
  assert.equal(meta.actionMemory['rank:2'], undefined)
  assert.equal(resolveActionTarget('rank:1', env.doc, meta.actionMemory['rank:1']).href, 'https://example.test/trend/1')
})
