import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { pathToFileURL } from 'node:url'
import { JSDOM } from 'jsdom'
import { compileScript, parse } from '@vue/compiler-sfc'
import { collectPage } from '../collect/index.js'
import { loadFixture } from '../collect/fixture.js'
import { contrastRatio } from '../collect/color.js'
import { styles } from './styles.js'
import { weatherIcon, dustSegments } from '../view/widgetView.js'

const require = createRequire(import.meta.url)
const componentModules = new Map()

// 이미 설치된 Vue 컴파일러로 SFC를 읽어 실제 이벤트와 렌더링을 검증한다.
async function componentUrl(url) {
  if (componentModules.has(url.href)) return componentModules.get(url.href)
  const source = await readFile(url, 'utf8')
  const { descriptor } = parse(source, { filename: url.pathname })
  assert.equal(descriptor.styles.length, 0, '스타일은 styles.js에서만 제공해야 합니다')
  let code = compileScript(descriptor, { id: url.pathname, inlineTemplate: true }).content
  const imports = [...code.matchAll(/from\s+['"]([^'"]+)['"]/g)]
  for (const match of imports) {
    const specifier = match[1]
    const resolved = specifier.endsWith('.vue')
      ? await componentUrl(new URL(specifier, url))
      : specifier.startsWith('.')
        ? new URL(specifier, url).href
        : pathToFileURL(require.resolve(specifier)).href
    code = code.replace(match[0], `from ${JSON.stringify(resolved)}`)
  }
  const compiled = `data:text/javascript;base64,${Buffer.from(code).toString('base64')}`
  componentModules.set(url.href, compiled)
  return compiled
}

function page() {
  const actions = Array.from({ length: 16 }, (_, index) => ({
    id: `a${index + 1}`, no: index + 1, kind: 'link', label: `서비스 ${index + 1}`,
  }))
  return {
    model: {
      title: '우리 마을 포털',
      actions,
      blocks: [{ id: 'b1', type: 'paragraph', text: '우리 마을의 서비스를 찾아보고 방문하기 전에 필요한 서류와 이용 시간을 확인해 주세요.' }],
      inputs: [{ id: 'i1', kind: 'search', label: '무엇을 찾을까요?', submit_id: 'a1' }],
      nav: [{ id: 'n1', label: '사이트 처음으로' }],
    },
    meta: {
      host: 'example.test', siteColor: '#008037',
      dialog: { blockIds: [], actionIds: [] },
      sections: [{ title: '자주 쓰는 서비스', actionIds: actions.map(action => action.id) }],
      hidden: { ads: 1 },
    },
  }
}

test('쉬운 화면의 실제 컴포넌트와 명령 연결', async t => {
  const dom = new JSDOM('<div id="app"></div>')
  const previous = new Map()
  for (const key of ['window', 'document', 'Element', 'HTMLElement', 'SVGElement', 'Node']) {
    previous.set(key, Object.getOwnPropertyDescriptor(globalThis, key))
    Object.defineProperty(globalThis, key, { configurable: true, value: key === 'window' ? dom.window : dom.window[key] })
  }
  const { createApp, nextTick } = await import('vue')
  const { recommendationItems, isRecommendedCommand, resolveRecommendedNumber } = await import('../recommend.js')
  const { default: OverlayApp } = await import(await componentUrl(new URL('./OverlayApp.vue', import.meta.url)))
  let app
  let commands
  let closed
  let controls
  const root = dom.window.document.getElementById('app')
  const button = label => [...root.querySelectorAll('button')].find(item => item.getAttribute('aria-label') === label)
  async function mount(data = page()) {
    app?.unmount()
    recommendationItems.value = []
    commands = []
    closed = false
    const runCommand = command => commands.push(command)
    runCommand.connect = value => {
      controls = value
      return () => { if (controls === value) controls = null }
    }
    app = createApp(OverlayApp, {
      ...data,
      runCommand,
      onClose: () => { closed = true },
    })
    app.mount(root)
    await nextTick()
  }
  t.after(() => {
    app?.unmount()
    recommendationItems.value = []
    dom.window.close()
    for (const [key, descriptor] of previous) {
      if (descriptor) Object.defineProperty(globalThis, key, descriptor)
      else delete globalThis[key]
    }
  })

  const choose = async title => {
    const card = [...root.querySelectorAll('.sm-category')].find(el => el.querySelector('strong').textContent === title)
    assert.ok(card, title)
    card.click()
    await nextTick()
  }
  const consecutive = () => {
    const numbers = [...root.querySelectorAll('.sm-action-no')].map(el => Number(el.textContent)).filter(no => no > 0)
    assert.deepEqual(numbers, numbers.map((_, index) => index + 1))
  }
  await t.test('수집 완료 후 빈 화면만 안내하고 원래 화면으로 닫는다', async () => {
    await mount({})
    assert.match(root.textContent, /페이지를 읽고 있어요/)
    assert.equal(root.querySelector('.sm-empty'), null)
    const data = page()
    Object.assign(data.model, { actions: [], blocks: [], inputs: [], nav: [] })
    data.meta.sections = []
    await mount(data)
    assert.match(root.querySelector('.sm-empty').textContent, /이 화면은 쉽게 정리하지 못했어요/)
    assert.match(root.querySelector('.sm-empty').textContent, /원래 화면에서 이용해 주세요/)
    button('1 원래 화면으로').click()
    assert.equal(closed, true)
    recommendationItems.value = [{ id: 'a1', label: '추천 기능', reason: '자주 쓰는 기능' }]
    await nextTick()
    assert.equal(root.querySelector('.sm-empty'), null)
    assert.ok(root.querySelector('.sm-recommend'))
    recommendationItems.value = []
    await nextTick()
    assert.ok(root.querySelector('.sm-empty'))
    app._instance.props.model = page().model
    app._instance.props.meta = page().meta
    await nextTick()
    assert.equal(root.querySelector('.sm-empty'), null)
    assert.ok(root.querySelector('.sm-page-search'))
  })

  await t.test('T-17 날씨 그림과 미세먼지 단계는 원문을 보존한다', () => {
    for (const [state, icon] of [['맑음', '☀'], ['흐림', '☁'], ['소나기', '🌧'], ['눈', '❄'], ['천둥', '⛈'], ['', '🌡']]) {
      assert.equal(weatherIcon(state), icon)
    }
    const text = '미세먼지 좋음 · 초미세먼지 보통 / 미세먼지 나쁨 · 초미세먼지 매우 나쁨 (관측 중)'
    const parts = dustSegments(text)
    assert.equal(parts.map(part => part.text).join(''), text)
    assert.deepEqual(parts.filter(part => part.level).map(part => part.level), ['good', 'normal', 'bad', 'very-bad'])
    assert.deepEqual(dustSegments('관측 정보 없음'), [{ text: '관측 정보 없음', level: '' }])
  })
  const cards = () => [...root.querySelectorAll('.sm-cat-card')]
  const cardNo = el => Number(el.querySelector('.sm-action-no').textContent)
  const cardByTitle = title => cards().find(el => el.querySelector('.sm-cat-title').textContent.replace('★ ', '') === title)

  await t.test('T-27 첫 화면: 검색 1번 다음 카테고리 캐러셀, 이전·다음은 번호 없이 넘기기만', async () => {
    await mount()
    consecutive()
    assert.deepEqual(cards().map(el => el.querySelector('.sm-cat-title').textContent), ['자주 쓰는 서비스', '페이지 글', '사이트 메뉴'])
    assert.equal(cardNo(cards()[0]), 2)
    assert.ok(cards()[0].classList.contains('sm-cat-center'))
    assert.match(cards()[0].getAttribute('aria-label'), /^2번 자주 쓰는 서비스, 15개$/)
    button('다음 카드로 넘기기').click()
    await nextTick()
    assert.ok(cards()[1].classList.contains('sm-cat-center'))
    button('이전 카드로 넘기기').click()
    button('이전 카드로 넘기기').click()
    await nextTick()
    assert.ok(cards()[2].classList.contains('sm-cat-center'), '처음에서 이전이면 마지막으로')
    assert.equal(commands.length, 0)
    assert.ok([...root.querySelectorAll('button')].every(el => el.getAttribute('aria-label')))
  })

  await t.test('T-27 카테고리를 고르면 서비스 캐러셀 8개와 9번 다음 묶음, 0번으로 돌아온다', async () => {
    await mount()
    cardByTitle('자주 쓰는 서비스').click()
    await nextTick()
    assert.equal(root.querySelector('.sm-cat-head h2').textContent, '자주 쓰는 서비스')
    assert.deepEqual(cards().map(cardNo), [1, 2, 3, 4, 5, 6, 7, 8])
    assert.match(root.querySelector('.sm-cat-range').textContent, /15개 중 1~8번째/)
    cards()[0].click()
    assert.deepEqual(commands.at(-1), { action: 'OPEN', target: 'a2' })
    button('9번 다음 7개 보기').click()
    await nextTick()
    assert.equal(cards()[0].querySelector('.sm-cat-title').textContent, '서비스 10')
    assert.ok(button('8번 처음 8개로'))
    assert.ok(button('페이지 글 카테고리로 가기'))
    button('0번 처음으로').click()
    await nextTick()
    assert.ok(root.querySelector('.sm-cat-home'))
  })

  await t.test('T-27 실행기 번호: 화면 밖 카드도 번호로 열고, 0번은 한 단계 뒤로, 검색은 1번', async () => {
    await mount()
    const searchInput = root.querySelector('.sm-page-search input')
    searchInput.value = '도서관'
    assert.deepEqual(await controls.resolveNumber(1, 'OPEN'), { action: 'SEARCH', input: 'i1', query: '도서관' })
    assert.equal(await controls.resolveNumber(4, 'READ'), undefined)
    assert.equal(await controls.resolveNumber(4, 'OPEN'), true)
    assert.equal(root.querySelector('.sm-cat-head h2').textContent, '사이트 메뉴')
    assert.equal(await controls.resolveNumber(1, 'OPEN'), 'n1')
    assert.equal(await controls.backToHome(), true)
    assert.ok(root.querySelector('.sm-cat-home'))
    assert.equal(await controls.backToHome(), false)
    await controls.resolveNumber(2, 'OPEN')
    assert.equal(await controls.resolveNumber(9, 'OPEN'), true)
    assert.match(root.querySelector('.sm-cat-range').textContent, /9~15번째/)
    assert.equal(await controls.resolveNumber(0, 'OPEN'), true)
    assert.ok(root.querySelector('.sm-cat-home'))
  })

  await t.test('T-27 탭 카테고리: 고르면 원래 화면의 탭을 누르고, 재수집되면 기사 목록을 보여 준다', async () => {
    const data = await collectPage({ doc: await loadFixture(t, 'easy-widgets') })
    const widget = data.meta.widgets.find(item => item.kind === 'list' && item.tabIds.length >= 2)
    await mount(data)
    const waiting = cards().find(el => /눌러서 불러와요/.test(el.getAttribute('aria-label')))
    assert.ok(waiting)
    const title = waiting.querySelector('.sm-cat-title').textContent
    const tabId = widget.tabIds.find(id => (data.meta.labels[id] || data.model.actions.find(a => a.id === id).label).endsWith(title))
    waiting.click()
    await nextTick()
    assert.deepEqual(commands.at(-1), { action: 'OPEN', target: tabId })
    assert.match(root.querySelector('.sm-cat-loading').textContent, /불러오고 있어요/)
    app._instance.props.meta = { ...data.meta, selectedTabs: [tabId] }
    await nextTick()
    assert.equal(root.querySelector('.sm-cat-loading'), null)
    const list = root.querySelectorAll('.sm-article-card')
    assert.equal(list.length, Math.min(8, widget.items.length))
    list[0].querySelector('.sm-article-read').click()
    assert.deepEqual(commands.at(-1), { action: 'READ', target: widget.items[0].id })
    assert.equal(await controls.resolveNumber(1, 'OPEN'), widget.items[0].id)
  })

  await t.test('T-27 정보 카드는 번호 없이 첫 화면 아래, 추천 항목은 ★와 추천 명령', async () => {
    const data = await collectPage({ doc: await loadFixture(t, 'portal-header-shortcuts') })
    await mount(data)
    const info = root.querySelector('.sm-cat-info')
    assert.ok(info.querySelector('.sm-weather'))
    assert.ok(info.querySelector('.sm-stock'))
    assert.equal(info.querySelector('.sm-action-no'), null)
    const id = data.meta.shortcuts[2]
    recommendationItems.value = [{ id, label: '추천', reason: '자주 눌렀어요' }]
    await nextTick()
    const card = cardByTitle('서비스 바로가기')
    assert.ok(card.classList.contains('sm-cat-recommended'))
    assert.equal(cards()[0], card, '추천이 든 카테고리를 앞으로')
    card.click()
    await nextTick()
    const tile = root.querySelector('.sm-cat-recommended')
    assert.match(tile.getAttribute('aria-label'), /추천/)
    tile.click()
    assert.deepEqual(commands.at(-1), { action: 'OPEN', target: id })
    assert.equal(isRecommendedCommand(commands.at(-1)), true)
    assert.equal(root.querySelector('.sm-recommend'), null)
  })

  await t.test('T-27 고대비와 좁은 화면에서도 카드·버튼 이름이 있고 확인 카드는 그대로 동작한다', async child => {
    const style = dom.window.document.createElement('style')
    style.textContent = styles
    dom.window.document.head.append(style)
    const previousObserver = globalThis.ResizeObserver
    let resize
    globalThis.ResizeObserver = class { constructor(callback) { resize = callback } observe() {} disconnect() {} }
    try {
      await mount({ ...page(), settings: { high_contrast: true } })
      resize([{ contentRect: { width: 360 } }])
      await nextTick()
      assert.ok(root.querySelector('.sm-easy').classList.contains('sm-high-contrast'))
      assert.equal(root.querySelector('.sm-easy').dataset.size, 'narrow')
      assert.ok([...root.querySelectorAll('button')].every(el => el.getAttribute('aria-label')))
      let accepted = 0
      child.mock.timers.enable({ apis: ['setTimeout'] })
      controls.showResult({ message: '삭제할까요?', needsConfirm: true }, () => { accepted++ })
      await nextTick()
      assert.ok(root.querySelector('[role="alertdialog"]'))
      button('확인 1번 예, 누를게요').click()
      await nextTick()
      assert.equal(accepted, 1)
      controls.zoom('in')
      await nextTick()
      assert.equal(root.querySelector('.sm-easy').style.getPropertyValue('--sm-scale'), '1.2')
    } finally {
      style.remove()
      if (previousObserver) globalThis.ResizeObserver = previousObserver
      else delete globalThis.ResizeObserver
    }
  })

  await t.test('첫 화면 검색·카드 번호와 SEARCH 명령', async () => {
    await mount()
    consecutive()
    assert.equal(root.querySelectorAll('.sm-page-search').length, 1)
    const input = root.querySelector('.sm-page-search input')
    input.value = '주민등록등본'
    input.dispatchEvent(new dom.window.Event('input', { bubbles: true }))
    button('1번 검색').click()
    assert.deepEqual(commands, [{ action: 'SEARCH', input: 'i1', query: '주민등록등본' }])
    input.value = '   '
    input.dispatchEvent(new dom.window.Event('input', { bubbles: true }))
    button('1번 검색').click()
    assert.equal(commands.length, 1)
  })
  await t.test('팝업 중복 제거·목록 설명·가림 처리와 요약 표시를 유지한다', async child => {
    const doc = await loadFixture(child, 'easy-dialogs')
    await mount(await collectPage({ doc }))
    const popup = root.querySelector('.sm-dialog-card')
    assert.equal(popup.querySelectorAll('.sm-action').length, 6)
    assert.match(popup.textContent, /작업 일정: 수요일 저녁부터 목요일 아침까지/)
    assert.doesNotMatch(root.textContent, /숨은 글자|보조 장식|읽으면 안 되는 값/)
    consecutive()
    const summaryDoc = await loadFixture(child, 'easy-summary')
    await mount(await collectPage({ doc: summaryDoc }))
    assert.match(root.querySelector('.sm-summary-card p').textContent, /^방문하실 때 필요한 서류/)
    assert.doesNotMatch(root.querySelector('.sm-summary-card').textContent, /AI 요약|머리말|꼬리말/)
  })
  await t.test('폭 1280·900·600과 배율 1·2에서 반응형 상태를 정한다', async () => {
    const previousObserver = globalThis.ResizeObserver
    let resize
    globalThis.ResizeObserver = class {
      constructor(callback) { resize = callback }
      observe() {}
      disconnect() {}
    }
    try {
      for (const width of [1280, 900, 600]) {
        await mount()
        resize([{ contentRect: { width }, borderBoxSize: [{ inlineSize: width }] }])
        await nextTick()
        assert.equal(root.querySelector('.sm-easy').dataset.size, width >= 1000 ? 'wide' : width >= 650 ? 'mid' : 'narrow')
        for (let step = 0; step < 10; step += 1) {
          button('글자 키우기').click()
          await nextTick()
        }
        assert.equal(root.querySelector('.sm-easy').dataset.size, 'narrow')
      }
    } finally {
      if (previousObserver) globalThis.ResizeObserver = previousObserver
      else delete globalThis.ResizeObserver
    }
  })

  await t.test('저장 설정은 즉시 반영하고 탭 배율은 재수집에 유지하며 로그아웃 때 초기화한다', async () => {
    const settings = { font_scale: 1.6, high_contrast: true, default_mode: 'badge' }
    await mount({ ...page(), settings })
    const easy = () => root.querySelector('.sm-easy')
    const scale = () => easy().style.getPropertyValue('--sm-scale')
    assert.equal(scale(), '1.6')
    assert.ok(easy().classList.contains('sm-high-contrast'))
    assert.equal(easy().dataset.defaultMode, 'badge')
    for (const color of ['--sm-ink', '--sm-accent']) {
      assert.ok(contrastRatio(easy().style.getPropertyValue(color), easy().style.getPropertyValue('--sm-page')) >= 7)
    }
    button('글자 키우기').click()
    await nextTick()
    assert.equal(scale(), '1.7')
    assert.equal(settings.font_scale, 1.6)
    assert.equal(commands.length, 0)
    app._instance.props.meta = { ...page().meta }
    await nextTick()
    assert.equal(scale(), '1.7')
    app._instance.props.settings = { ...settings, font_scale: 1.2, high_contrast: false, default_mode: 'easy' }
    await nextTick()
    assert.equal(scale(), '1.2')
    assert.equal(easy().classList.contains('sm-high-contrast'), false)
    assert.equal(easy().dataset.defaultMode, 'easy')
    app._instance.props.settings = null
    await nextTick()
    assert.equal(scale(), '1')
    await mount({ ...page(), settings })
    assert.equal(scale(), '1.6')
  })

  await t.test('상단 도구는 번호 없이 접근성 이름을 제공하고 배율을 1~2배로 제한한다', async () => {
    await mount()
    const toolbar = root.querySelector('.sm-toolbar')
    assert.doesNotMatch(toolbar.textContent, /도구 \d/)
    assert.ok(root.querySelector('[aria-live="polite"].sm-sr-only'))
    for (let count = 0; count < 15; count += 1) {
      button('글자 키우기').click()
      await nextTick()
    }
    assert.equal(root.querySelector('.sm-easy').style.getPropertyValue('--sm-scale'), '2')
    assert.equal(button('글자 키우기').disabled, true)
    for (let count = 0; count < 15; count += 1) {
      button('글자 줄이기').click()
      await nextTick()
    }
    assert.equal(button('글자 줄이기').disabled, true)
    button('페이지 읽어 주기').click()
    button('원래 화면으로 돌아가기 Alt+S').click()
    assert.deepEqual(commands, [{ action: 'SUMMARIZE' }])
    assert.equal(closed, true)
    assert.ok([...root.querySelectorAll('button')].every(item => item.getAttribute('aria-label')))
  })
})
