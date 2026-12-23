import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { pathToFileURL } from 'node:url'
import { JSDOM } from 'jsdom'
import { compileScript, parse } from '@vue/compiler-sfc'
import { buildWidgetView } from './widgetView.js'
import { buildEasyView } from './easyView.js'

function page(changed = false) {
  const items = (prefix, title) => Array.from({ length: 3 }, (_, i) => ({ id: `${prefix}${i}`, title: `${title} ${i}` }))
  const main = items('main', '오늘의 주요 소식입니다')
  const extra = items(changed ? 'new' : 'old', changed ? '새로 선택한 지역 소식입니다' : '기존 지역 소식입니다')
  const tabs = ['m1', 'm2', 't1', 't2'].map((id, i) => ({ id, kind: 'button', label: ['뉴스', '문화', '지역', '생활'][i] }))
  return {
    model: { url: 'https://fiction.test/', title: '가상 포털', nav: [], inputs: [], blocks: [],
      actions: [...tabs, ...[...main, ...extra].map(item => ({ id: item.id, label: item.title, kind: 'link' }))]
        .map((item, i) => ({ ...item, no: i + 1 })) },
    meta: { host: 'fiction.test', revision: changed ? 2 : 1, sections: [], hidden: {},
      selectedTabs: ['m1', changed ? 't2' : 't1'], dialog: { actionIds: [], blockIds: [] }, widgets: [
        { key: main[0].id, title: '오늘의 소식', kind: 'list', role: 'headline', tabIds: ['m1', 'm2'], items: main, top: 0 },
        { key: extra[0].id, title: '지역 소식', kind: 'list', role: 'headline', tabIds: ['t1', 't2'], items: extra, top: 100 },
      ] },
  }
}

test('T-43 3: 보조 위젯의 탭·선택 상태와 기사 교체 후 카드 키를 보존한다', () => {
  const before = page()
  const after = page(true)
  const oldView = buildWidgetView(before.model, before.meta)
  const nextView = buildWidgetView(after.model, after.meta)
  const oldCard = oldView.extraCategories.find(card => card.title === '지역 소식')
  const nextCard = nextView.extraCategories.find(card => card.title === '지역 소식')
  assert.deepEqual(oldCard.tabs.map(tab => [tab.id, tab.selected]), [['t1', true], ['t2', false]])
  assert.deepEqual(nextCard.tabs.map(tab => [tab.id, tab.selected]), [['t1', false], ['t2', true]])
  assert.equal(nextCard.key, oldCard.key)
  assert.deepEqual(nextCard.groups.flatMap(group => group.actions).map(item => item.id), ['new0', 'new1', 'new2'])
  assert.deepEqual(oldView.main[0].tabs.map(tab => tab.id), ['m1', 'm2'])
  before.meta.widgets[1].tabIds = []
  assert.deepEqual(buildWidgetView(before.model, before.meta).extraCategories.find(card => card.title === '지역 소식').tabs, [])
})

test('T-43 4: 두 항목 메뉴도 위젯 더 보기에 남고 같은 이름 카드와 중복 링크는 합쳐진다', () => {
  const data = page()
  data.meta.menus = [{ title: '지역 소식', items: [
    { id: 'menu1', label: '기존 지역 소식입니다 0', href: 'https://fiction.test/first' },
    { id: 'menu2', label: '신청 안내', href: 'https://fiction.test/apply' },
  ] }, { title: '민원서비스', items: [
    { id: 'menu3', label: '서류 안내', href: 'https://fiction.test/docs' },
    { id: 'menu4', label: '조회 안내', href: 'https://fiction.test/check' },
  ] }]
  data.meta.actionMemory = { old0: { href: 'https://fiction.test/first' } }
  const view = buildWidgetView(data.model, data.meta)
  assert.equal(view.extraCategories.filter(card => card.title === '지역 소식').length, 1)
  const actions = view.extraCategories.find(card => card.title === '지역 소식').groups.flatMap(group => group.actions)
  assert.equal(actions.filter(item => item.label === '기존 지역 소식입니다 0').length, 1)
  assert.ok(actions.some(item => item.id === 'menu2'))
  assert.equal(view.extraCategories.find(card => card.title === '민원서비스').count, 2)
  assert.equal(buildEasyView(data.model, data.meta).categories.find(card => card.title === '민원서비스').count, 2)
})

const require = createRequire(import.meta.url)
const componentModules = new Map()
// 설치된 Vue 컴파일러로 실제 상세 화면의 클릭·재수집을 검증한다.
async function componentUrl(url) {
  if (componentModules.has(url.href)) return componentModules.get(url.href)
  const { descriptor } = parse(await readFile(url, 'utf8'), { filename: url.pathname })
  let code = compileScript(descriptor, { id: url.pathname, inlineTemplate: true }).content
  for (const match of [...code.matchAll(/from\s+['"]([^'"]+)['"]/g)]) {
    const specifier = match[1]
    const resolved = specifier.endsWith('.vue') ? await componentUrl(new URL(specifier, url))
      : specifier.startsWith('.') ? new URL(specifier, url).href : pathToFileURL(require.resolve(specifier)).href
    code = code.replace(match[0], `from ${JSON.stringify(resolved)}`)
  }
  const compiled = `data:text/javascript;base64,${Buffer.from(code).toString('base64')}`
  componentModules.set(url.href, compiled)
  return compiled
}

test('T-43 3: 실제 Vue 상세에서 탭 클릭 후 같은 카드와 새 기사를 유지한다', async t => {
  const dom = new JSDOM('<div id="app"></div>')
  const previous = new Map()
  for (const key of ['window', 'document', 'Element', 'HTMLElement', 'SVGElement', 'Node']) {
    previous.set(key, Object.getOwnPropertyDescriptor(globalThis, key))
    Object.defineProperty(globalThis, key, { configurable: true, value: key === 'window' ? dom.window : dom.window[key] })
  }
  const { createApp, h, shallowRef, nextTick } = await import('vue')
  const { default: OverlayApp } = await import(await componentUrl(new URL('../overlay/OverlayApp.vue', import.meta.url)))
  const root = dom.window.document.getElementById('app')
  let app
  t.after(() => {
    app?.unmount()
    dom.window.close()
    for (const [key, descriptor] of previous) {
      if (descriptor) Object.defineProperty(globalThis, key, descriptor)
      else delete globalThis[key]
    }
  })
  for (const cached of [false, true]) {
    await t.test(cached ? '저장된 보조 탭은 명령 없이 상세에서 전환한다' : '실제 명령 뒤 첫 기사 ID가 달라져도 상세를 유지한다', async () => {
      app?.unmount()
      const initial = page()
      if (cached) initial.meta.tabItems = { t2: page(true).meta.widgets[1].items }
      const data = shallowRef(initial)
      const commands = []
      const runCommand = command => {
        commands.push(command)
        if (command.target === 't2') data.value = page(true)
      }
      app = createApp({ setup: () => () => h(OverlayApp, { ...data.value, runCommand, onClose: () => {} }) })
      app.mount(root)
      await nextTick()
      const more = [...root.querySelectorAll('button')].find(button => /^\d+번 더 보기$/.test(button.getAttribute('aria-label')))
      assert.ok(more)
      more.click()
      await nextTick()
      const card = [...root.querySelectorAll('.sm-category')].find(card => card.querySelector('strong')?.textContent === '지역 소식')
      assert.ok(card)
      card.click()
      await nextTick()
      const tab = [...root.querySelectorAll('.sm-tabs button')].find(button => /생활/.test(button.textContent))
      assert.ok(tab)
      tab.click()
      await nextTick()
      await nextTick()
      assert.equal(root.querySelector('.sm-detail-heading h2')?.textContent, '지역 소식')
      assert.match(root.textContent, /새로 선택한 지역 소식입니다 0/)
      assert.doesNotMatch(root.textContent, /기존 지역 소식입니다 0/)
      assert.equal([...root.querySelectorAll('.sm-tabs button')].find(button => /생활/.test(button.textContent))?.getAttribute('aria-pressed'), 'true')
      assert.deepEqual(commands, cached ? [] : [{ action: 'OPEN', target: 't2' }])
    })
  }
})

test('T-43 1: 오른쪽 순위에 나온 줄은 주소가 다른 복제 링크라도 더 보기에 되풀이하지 않는다', () => {
  const data = page()
  const lines = ['가상 축제', '가상 마을', '가상 시장'].map((text, i) => ({ no: i + 1, text, trend: '', id: null, href: `https://fiction.test/a${i}` }))
  const copies = lines.map((line, i) => ({ id: `copy${i}`, kind: 'link', label: `${line.no} ${line.text} ,상승`, no: 20 + i }))
  const others = [0, 1, 2].map(i => ({ id: `talk${i}`, kind: 'link', label: `${i + 1} 다른 순위 ${i}`, no: 30 + i }))
  data.model.actions.push(...copies, ...others)
  data.meta.sections = [{ title: '모음', role: 'headline', actionIds: [...copies, ...others].map(item => item.id), tabIds: [] }]
  data.meta.widgets.push({ key: 'rank-1', kind: 'rank', role: 'info', title: '실시간', tabIds: [],
    rank: { no: 1, text: lines[0].text, nextId: null, items: lines } })
  const ids = buildWidgetView(data.model, data.meta).extraCategories
    .flatMap(card => card.groups.flatMap(group => group.actions)).map(item => item.id)
  assert.ok(!ids.some(id => id.startsWith('copy')))
  assert.equal(ids.filter(id => id.startsWith('talk')).length, 3)
})
