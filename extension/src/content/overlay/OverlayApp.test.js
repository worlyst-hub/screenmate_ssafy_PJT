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
  let refreshes
  const root = dom.window.document.getElementById('app')
  const button = label => [...root.querySelectorAll('button')].find(item => item.getAttribute('aria-label') === label)
  async function mount(data = page()) {
    app?.unmount()
    recommendationItems.value = []
    commands = []
    closed = false
    refreshes = 0
    const runCommand = command => commands.push(command)
    runCommand.refresh = () => { refreshes++ }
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
    assert.match(root.textContent, /불러오는 중이에요/)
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
    button('새로 고침').click()
    app._instance.props.model = page().model
    app._instance.props.meta = page().meta
    await nextTick()
    assert.equal(root.querySelector('.sm-empty'), null)
    assert.ok(root.querySelector('.sm-page-search'))
  })

  await t.test('관심사는 펼친 다른 내용보다 아래, 숨김 안내 바로 위에 둔다', async () => {
    const data = await collectPage({ doc: await loadFixture(t, 'easy-widgets') })
    data.meta.hidden.ads = 1
    await mount(data)
    root.querySelector('.sm-others > button').click()
    await nextTick()
    const interest = root.querySelector('.sm-interest')
    assert.equal(root.querySelector('.sm-widget-head .sm-interest'), null)
    assert.ok(interest.previousElementSibling.matches('.sm-others'))
    assert.ok(interest.nextElementSibling.matches('.sm-others-hidden'))
    assert.equal(interest.nextElementSibling.nextElementSibling, null)
    assert.ok(interest.querySelector('a').href.endsWith('/settings'))
  })

  await t.test('T-17 오프라인 위젯: 폭·배율별 검색 한 줄과 계정 버튼, 오른쪽 열 순서', async () => {
    const style = dom.window.document.createElement('style')
    style.textContent = styles
    dom.window.document.head.append(style)
    const previousObserver = globalThis.ResizeObserver
    let resize
    globalThis.ResizeObserver = class {
      constructor(callback) { resize = callback }
      observe() {}
      disconnect() {}
    }
    const css = selector => dom.window.getComputedStyle(root.querySelector(selector))
    try {
      const data = await collectPage({ doc: await loadFixture(t, 'easy-widgets') })
      data.meta.palette = { accent: '#fee500', accent2: '#0066ff' }
      const accountId = data.meta.accounts[0]
      data.meta.labels[accountId] = '카카오계정으로 로그인'
      for (const width of [1440, 1280, 900, 650, 600, 360]) {
        for (const scale of [1, 2]) {
          await mount({ ...data, interests: { mode: 'manual', topics: ['news', 'weather', 'finance'] }, settings: { font_scale: scale } })
          resize([{ contentRect: { width } }])
          await nextTick()
          recommendationItems.value = [{ id: accountId, label: '로그인', reason: '자주 사용하는 기능이에요' }]
          await nextTick()
          assert.equal(css('.sm-page-search').display, 'flex')
          assert.equal(css('.sm-page-search').flexWrap, 'nowrap')
          assert.equal(css('.sm-page-search input').minWidth, '0px')
          assert.equal(css('.sm-page-search button').flexShrink, '0')
          assert.equal(css('.sm-page-search button').width, 'auto')
          assert.equal(root.querySelector('.sm-page-search').firstElementChild.className, 'sm-action-no')
          assert.equal(root.querySelector('.sm-page-search input').placeholder, '검색어를 말하거나 입력하세요')
          // T-30: 오른쪽 내 계정 칸에 로그인 버튼을 번호와 함께 바로 둔다. 추천 줄은 따로 그리지 않는다.
          assert.match(root.querySelector('.sm-account-primary').getAttribute('aria-label'), /^\d+번 /)
          assert.equal(root.querySelector('.sm-recommend'), null)
          assert.deepEqual([...root.querySelector('.sm-widget-side').children].map(el => el.classList[1]),
            ['sm-weather', 'sm-stock', 'sm-rank', 'sm-account'])
          const wide = width / scale >= 1000
          assert.equal(css('.sm-widget-columns').gridTemplateColumns, wide ? 'minmax(0px, 2fr) minmax(300px, 1fr)' : 'minmax(0px, 1fr)')
          if (width / scale < 650) assert.equal(css('.sm-page-search-label').display, 'none')
          const nos = [...root.querySelectorAll('.sm-action-no')].map(el => Number(el.textContent))
          assert.deepEqual(nos, nos.map((_, i) => i + 1), '첫 화면 번호는 1부터 빠짐없이 이어진다')
          assert.ok([...root.querySelectorAll('button')].every(el => el.getAttribute('aria-label')))
        }
      }
      const link = root.querySelector('.sm-interest a')
      assert.equal(link.href, 'http://localhost:5173/settings')
      assert.equal(link.target, '_blank')
      assert.ok(link.rel.includes('noopener'))
      assert.ok(root.querySelector('.sm-widget-heading .sm-tabs'))
      assert.equal(root.querySelector('.sm-widget-heading .sm-action-no'), null)
      assert.equal(root.querySelector('.sm-widget-list strong').textContent, data.meta.widgets.find(w => w.kind === 'list').items[0].title)
      const image = root.querySelector('.sm-widget-photo img')
      image.dispatchEvent(new dom.window.Event('error'))
      await nextTick()
      assert.equal(root.querySelector('.sm-widget-photo img'), null)
      assert.ok(root.querySelector('.sm-widget-photo'), '이미지 오류 때 회색 자리는 남긴다')
      assert.doesNotMatch(root.querySelector('.sm-weather').textContent, /가상동/)
      assert.ok(root.querySelector('.sm-dust-normal'))
      assert.ok(root.querySelector('.sm-dust-good'))
      assert.match(root.querySelector('.sm-stock-change.up').textContent, /▲/)
      assert.match(root.querySelector('.sm-stock-change.down').textContent, /▼/)
    } finally {
      style.remove()
      if (previousObserver) globalThis.ResizeObserver = previousObserver
      else delete globalThis.ResizeObserver
    }
  })
  await t.test('T-17 공통 틀·글자 대비와 고대비 덮어쓰기', async () => {
    const style = dom.window.document.createElement('style')
    style.textContent = styles
    dom.window.document.head.append(style)
    try {
      const data = await collectPage({ doc: await loadFixture(t, 'easy-widgets') })
      data.meta.palette = { accent: '#888888', accent2: '#eeee00' }
      await mount({ ...data, interests: { mode: 'manual', topics: ['finance'] } })
      const theme = root.querySelector('.sm-easy').style
      assert.equal(theme.getPropertyValue('--sm-page'), '#F5F5F7')
      assert.equal(theme.getPropertyValue('--sm-ink'), '#1F2328')
      assert.ok(contrastRatio(theme.getPropertyValue('--sm-accent-text'), theme.getPropertyValue('--sm-accent')) >= 4.5)
      assert.ok(contrastRatio(theme.getPropertyValue('--sm-link'), '#F5F5F7') >= 4.5)
      assert.ok(contrastRatio('#FFD43B', '#1F2328') >= 10)
      const css = selector => dom.window.getComputedStyle(root.querySelector(selector))
      for (const selector of ['.sm-stock-change.up', '.sm-stock-change.down']) {
        const computed = css(selector)
        assert.ok(contrastRatio(computed.color, computed.backgroundColor) >= 4.5, selector)
      }
      for (const color of ['#5B5F66', '#1D5FD0', '#18733A', '#A34800', '#D0312D']) {
        assert.ok(contrastRatio(color, '#ffffff') >= 4.5, color)
      }
      app._instance.props.settings = { high_contrast: true, font_scale: 2 }
      await nextTick()
      for (const selector of ['.sm-stock-change.up', '.sm-stock-change.down']) {
        assert.equal(css(selector).color, 'rgb(255, 255, 255)')
        assert.equal(css(selector).backgroundColor, 'rgb(0, 0, 0)')
      }
      assert.equal(css('.sm-dust-good').color, 'rgb(255, 255, 255)')
      assert.equal(css('.sm-topbar').backgroundColor, 'rgb(0, 0, 0)')
      await mount(page())
      assert.equal(css('.sm-page-search').flexWrap, 'nowrap', '일반 홈도 같은 검색 틀을 쓴다')
      assert.equal(css('.sm-topbar').backgroundColor, 'rgb(31, 35, 40)')
      await choose('자주 쓰는 서비스')
      assert.equal(css('.sm-topbar').backgroundColor, 'rgb(31, 35, 40)', '상세 화면도 같은 틀을 쓴다')
    } finally {
      style.remove()
    }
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
  await t.test('홈과 위젯의 추천 칸·이유·번호·OPEN 연결과 빈 결과', async () => {
    const basic = page()
    basic.meta.shortcuts = ['a2']
    for (const data of [basic]) {
      await mount({ ...data, settings: { high_contrast: true } })
      assert.equal(root.querySelector('.sm-recommend'), null)
      const existing = root.querySelector('.sm-shortcuts button, .sm-tabs button')
      existing.click()
      const id = commands.at(-1).target
      const existingNo = Number(existing.querySelector('.sm-action-no').textContent)
      recommendationItems.value = [{ id, label: '통합검색', reason: '이 페이지 이용자 90%가 누른 기능이에요' }]
      await nextTick()
      const row = root.querySelector('.sm-recommend')
      assert.ok(row.textContent.includes('★ 많이 쓰는 기능'))
      const recommended = row.querySelector('button')
      assert.equal(recommended.getAttribute('aria-label'), `${existingNo}번 통합검색, 이 페이지 이용자 90%가 누른 기능이에요`)
      assert.equal(root.querySelector('.sm-page-search').nextElementSibling, row)
      assert.equal(resolveRecommendedNumber(existingNo), id)
      recommended.click()
      assert.deepEqual(commands.at(-1), { action: 'OPEN', target: id })
      assert.equal(isRecommendedCommand(commands.at(-1)), true)
      existing.click()
      assert.equal(isRecommendedCommand(commands.at(-1)), false)
      recommendationItems.value = []
      await nextTick()
      assert.equal(root.querySelector('.sm-recommend'), null)
      assert.equal(resolveRecommendedNumber(existingNo), undefined)
    }
  })
  await t.test('T-26 위젯 화면의 추천은 서비스 칸에 ★로 들어가고 추천 명령으로 연다', async () => {
    const data = await collectPage({ doc: await loadFixture(t, 'portal-header-shortcuts') })
    await mount(data)
    assert.equal(root.querySelectorAll('.sm-service').length, 4)
    const first = root.querySelector('.sm-service')
    first.click()
    assert.deepEqual(commands.at(-1), { action: 'OPEN', target: data.meta.shortcuts[0] })
    assert.equal(isRecommendedCommand(commands.at(-1)), false)
    const id = data.meta.shortcuts[6]
    recommendationItems.value = [{ id, label: '추천', reason: '이용자가 많이 눌러요' }]
    await nextTick()
    assert.equal(root.querySelector('.sm-recommend'), null)
    const tile = root.querySelector('.sm-service-recommended')
    assert.equal(tile.getAttribute('aria-label'), `5번 ${data.meta.labels[id] || data.model.actions.find(a => a.id === id).label}, 추천: 이용자가 많이 눌러요`)
    assert.equal(tile.querySelector('.sm-service-main > .sm-service-pick').textContent, '★ 추천')
    assert.ok(!tile.querySelector('.sm-service-name').textContent.includes('★'))
    assert.match(root.querySelector('.sm-service-grid + .sm-service-reason').textContent, /추천 이유: 이용자가 많이 눌러요$/)
    tile.click()
    assert.deepEqual(commands.at(-1), { action: 'OPEN', target: id })
    assert.equal(isRecommendedCommand(commands.at(-1)), true)
    assert.equal(await controls.resolveNumber(5, 'OPEN'), id)
    recommendationItems.value = []
    await nextTick()
    assert.equal(root.querySelector('.sm-service-recommended'), null)
    assert.equal(root.querySelector('.sm-service-reason'), null)
  })
  await t.test('새 추천 번호는 기존 번호와 겹치지 않고 상세 화면에 남지 않는다', async () => {
    await mount()
    const max = Math.max(...[...root.querySelectorAll('.sm-action-no')].map(el => Number(el.textContent)))
    recommendationItems.value = [{ id: 'a2', label: '조회', reason: '주요 기능이에요' }]
    await nextTick()
    const no = Number(root.querySelector('.sm-recommend .sm-action-no').textContent)
    assert.equal(no, max + 1)
    assert.equal(resolveRecommendedNumber(no), 'a2')
    await choose('자주 쓰는 서비스')
    assert.equal(root.querySelector('.sm-recommend'), null)
    assert.equal(resolveRecommendedNumber(no), undefined)
  })
  await t.test('서버 관심사 entertainment가 연예 탭을 별표와 함께 맨 앞으로 옮긴다', async () => {
    const data = await collectPage({ doc: await loadFixture(t, 'easy-widgets') })
    const widget = data.meta.widgets.find(item => item.kind === 'list')
    const id = widget.tabIds.at(-1)
    data.model.actions.find(action => action.id === id).label = '연예'
    data.meta.labels[id] = '연예'
    widget.topic = 'entertain'
    await mount({ ...data, interests: { mode: 'manual', topics: ['entertainment'] } })
    root.querySelector('.sm-others > button').click()
    await nextTick()
    const card = [...root.querySelectorAll('.sm-category')].find(el => el.textContent.includes('더 보기'))
    card.click()
    await nextTick()
    const tab = root.querySelector('.sm-detail-group button')
    assert.ok(tab.textContent.includes('연예'))
    tab.click()
    assert.deepEqual(commands.at(-1), { action: 'OPEN', target: id })
  })
  await t.test('실행기 번호표·상세 뒤로·배율과 확인 카드의 승인·취소', async child => {
    await mount()
    const searchInput = root.querySelector('.sm-page-search input')
    searchInput.value = '도서관'
    assert.deepEqual(await controls.resolveNumber(1, 'OPEN'), { action: 'SEARCH', input: 'i1', query: '도서관' })
    assert.equal(searchInput.value, '')
    const category = root.querySelector('.sm-category')
    const no = Number(category.querySelector('.sm-action-no').textContent)
    assert.equal(await controls.resolveNumber(no, 'OPEN'), true)
    assert.ok(root.querySelector('.sm-detail-heading'))
    assert.equal(await controls.resolveNumber(1, 'OPEN'), 'a2')
    assert.equal(await controls.backToHome(), true)
    assert.equal(await controls.backToHome(), false)
    controls.zoom('in')
    await nextTick()
    assert.equal(root.querySelector('.sm-easy').style.getPropertyValue('--sm-scale'), '1.2')
    let accepted = 0
    child.mock.timers.enable({ apis: ['setTimeout'] })
    controls.showResult({ message: '주문할까요?', needsConfirm: true }, () => { accepted++ })
    await nextTick()
    assert.equal(root.querySelector('.sm-command-status[role="status"]').textContent, '주문할까요?')
    // T-34 안내줄은 본문을 밀지 않는 맨 끝의 높이 0 층에 뜨고, 아래 버튼 누르기를 막지 않는다.
    assert.equal(root.querySelector('.sm-easy').lastElementChild, root.querySelector('.sm-command-status').parentElement)
    assert.match(styles, /\.sm-status-layer \{ position: sticky;[^}]*height: 0; pointer-events: none;/)
    assert.match(styles, /\.sm-easy \.sm-command-status \{ position: absolute;/)
    child.mock.timers.tick(3000)
    await nextTick()
    assert.equal(root.querySelector('.sm-command-status'), null)
    assert.ok(root.querySelector('[role="alertdialog"]'), '확인 카드는 알림 시간이 지나도 유지한다')
    assert.equal(dom.window.document.activeElement, button('확인 2번 아니요'))
    button('확인 2번 아니요').click()
    await nextTick()
    assert.equal(accepted, 0)
    assert.equal(root.querySelector('[role="alertdialog"]'), null)
    controls.showResult({ message: '삭제할까요?', needsConfirm: true }, () => { accepted++ })
    await nextTick()
    button('확인 1번 예, 누를게요').click()
    button('확인 1번 예, 누를게요').click()
    await nextTick()
    assert.equal(accepted, 1)
    assert.equal(root.querySelector('[role="alertdialog"]'), null)
  })
  await t.test('실행기 위젯 번호는 서비스·뉴스·더 보기·상세 화면을 따른다', async () => {
    const data = await collectPage({ doc: await loadFixture(t, 'portal-header-shortcuts') })
    await mount(data)
    assert.equal(await controls.resolveNumber(2, 'OPEN'), data.meta.shortcuts[0])
    const story = root.querySelector('.sm-widget-list button')
    const storyNo = Number(story.querySelector('.sm-action-no').textContent)
    assert.equal(storyNo, 6)
    story.click()
    assert.equal(await controls.resolveNumber(storyNo, 'OPEN'), commands.at(-1).target)
    const othersNo = Number(root.querySelector('.sm-others > button').getAttribute('aria-label').match(/^\d+/)[0])
    assert.equal(othersNo, 6 + root.querySelectorAll('.sm-widget-list li').length + root.querySelectorAll('.sm-account-actions button').length)
    assert.equal(await controls.resolveNumber(othersNo, 'READ'), undefined)
    await controls.resolveNumber(othersNo, 'OPEN')
    const rest = [...root.querySelectorAll('.sm-category')].find(el => el.textContent.includes('다른 서비스'))
    await controls.resolveNumber(Number(rest.querySelector('.sm-action-no').textContent), 'OPEN')
    assert.ok(root.querySelector('.sm-detail-heading'))
    assert.equal(await controls.resolveNumber(1, 'OPEN'), data.meta.shortcuts[4])
    assert.equal(await controls.resolveNumber(0, 'OPEN'), true)
    assert.ok(root.querySelector('.sm-widget-columns'))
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
  await t.test('카드는 명령 없이 상세로 이동하고 9개 뒤 더 보기, 0번으로 돌아온다', async () => {
    await mount()
    assert.ok(root.querySelector('.sm-category .sm-preview'), '골라 보기 카드는 미리보기를 유지한다')
    await choose('자주 쓰는 서비스')
    assert.deepEqual(commands, [])
    assert.equal(root.querySelectorAll('.sm-action').length, 9)
    consecutive()
    button('1번 서비스 2').click()
    assert.deepEqual(commands, [{ action: 'OPEN', target: 'a2' }])
    root.querySelector('.sm-more').click()
    await nextTick()
    assert.equal(root.querySelectorAll('.sm-action').length, 15)
    consecutive()
    button('0번 처음으로').click()
    await nextTick()
    await choose('자주 쓰는 서비스')
    assert.equal(root.querySelectorAll('.sm-action').length, 15)
  })
  await t.test('재수집은 상세·펼침·포커스·스크롤을 유지하고 주소 변경은 초기화한다', async () => {
    const data = page()
    data.meta.pageUrl = 'https://example.test/a?q=1'
    await mount(data)
    await choose('자주 쓰는 서비스')
    root.querySelector('.sm-more').click()
    await nextTick()
    const active = button('1번 서비스 2')
    active.focus()
    root.querySelector('.sm-easy').scrollTop = 123
    Object.assign(app._instance.props, structuredClone(data))
    await nextTick()
    assert.equal(root.querySelectorAll('.sm-action').length, 15)
    assert.equal(dom.window.document.activeElement, active)
    assert.equal(root.querySelector('.sm-easy').scrollTop, 123)
    app._instance.props.meta = { ...data.meta, pageUrl: 'https://example.test/a?q=2' }
    await nextTick()
    assert.ok(root.querySelector('.sm-category'))
    await choose('자주 쓰는 서비스')
    assert.equal(root.querySelectorAll('.sm-action').length, 9)
    app._instance.props.meta = { ...data.meta, pageUrl: 'https://example.test/a?q=2', sections: [] }
    await nextTick()
    assert.ok(root.querySelector('.sm-detail-heading'), '같은 주소의 재수집은 상세 화면을 바꾸지 않는다')
  })
  await t.test('기사 제목 전체와 6개 표시, READ·OPEN은 원래 ID를 쓴다', async () => {
    const data = page()
    data.model.inputs = []
    data.model.actions[0].label = '길고 긴 기사 제목 '.repeat(20)
    data.meta.sections[0].kind = 'articles'
    await mount(data)
    await choose('자주 쓰는 서비스')
    assert.equal(root.querySelectorAll('.sm-article-card').length, 6)
    assert.equal(root.querySelector('.sm-action-label').textContent, data.model.actions[0].label)
    root.querySelector('.sm-article-read').click()
    root.querySelector('.sm-article-open').click()
    assert.deepEqual(commands, [{ action: 'READ', target: 'a1' }, { action: 'OPEN', target: 'a1' }])
    assert.equal(root.querySelector('button button'), null)
  })
  await t.test('메뉴는 마지막 카드 상세에 표시하고 페이지 글·입력칸은 별도 카드다', async () => {
    const data = page()
    data.model.inputs.push({ id: 'i2', label: '비밀번호', kind: 'password', sensitive: true, value: '절대 노출 금지' })
    await mount(data)
    assert.equal(root.querySelector('.sm-category:last-child strong').textContent, '사이트 메뉴')
    await choose('입력칸')
    assert.match(root.textContent, /원래 화면에서 직접 입력/)
    assert.doesNotMatch(root.textContent, /절대 노출 금지/)
    button('0번 처음으로').click()
    await nextTick()
    await choose('사이트 메뉴')
    button('1번 사이트 처음으로').click()
    assert.deepEqual(commands, [{ action: 'OPEN', target: 'n1' }])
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
  await t.test('팔레트 대비와 이미지 오류 대체, 선택 탭과 OPEN', async () => {
    const data = page()
    data.model.inputs = []
    data.meta.shortcuts = ['a1', 'a2', 'a3', 'a4']
    data.meta.icons = { a1: { type: 'image', src: 'https://example.test/icon.png' } }
    data.meta.sections[0].tabIds = ['a5', 'a6']
    data.meta.selectedTabs = ['a5']
    data.meta.palette = { page: '#f2f4f7', card: '#ffffff', ink: '#2c2e33', accent: '#fee500', accent2: '#0066ff' }
    await mount(data)
    const style = root.querySelector('.sm-easy').style
    assert.ok(contrastRatio(style.getPropertyValue('--sm-accent'), style.getPropertyValue('--sm-accent-text')) >= 4.5)
    root.querySelector('.sm-icon img').dispatchEvent(new dom.window.Event('error'))
    await nextTick()
    assert.equal(root.querySelector('.sm-icon'), null)
    await choose('자주 쓰는 서비스')
    assert.equal(root.querySelector('.sm-tabs button').getAttribute('aria-pressed'), 'true')
    root.querySelector('.sm-tabs button').click()
    assert.deepEqual(commands, [{ action: 'OPEN', target: 'a5' }])
    consecutive()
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

  await t.test('위젯 목록·더 보기 안 뉴스 카드(탭·전체 기사)와 T-09 상세 왕복', async () => {
    const data = await collectPage({ doc: await loadFixture(t, 'easy-widgets') })
    const list = data.meta.widgets.find(widget => widget.topic === 'news')
    await mount({ ...data, interests: { mode: 'manual', topics: ['news', 'weather', 'finance'] } })
    assert.ok(root.querySelector('.sm-widget-columns'))
    assert.equal(root.querySelectorAll('.sm-widget-list li').length, Math.min(8, list.items.length))
    assert.equal(root.querySelector('.sm-widget-pager'), null)
    assert.equal(commands.length, 0, '관심 탭을 자동 실행하지 않는다')
    root.querySelector('.sm-widget-list button').click()
    assert.deepEqual(commands, [{ action: 'OPEN', target: list.items[0].id }])
    assert.equal(root.querySelectorAll('.sm-stock-list li').length, 3)
    root.querySelector('.sm-others > button').click()
    await nextTick()
    // 더 보기 카드는 이름과 개수만 보여 주고 기사 제목 미리보기는 넣지 않는다.
    const moreCards = [...root.querySelectorAll('.sm-others .sm-category')]
    assert.ok(moreCards.length)
    assert.ok(moreCards.every(card => !card.querySelector('.sm-preview')
      && card.querySelector('strong').textContent && /^\d+개$/.test(card.querySelector('.sm-category-heading > span').textContent)))
    await choose('오늘의 소식 더 보기')
    assert.ok(root.querySelector('.sm-detail-heading'))
    const tab = root.querySelector('.sm-detail-group button')
    assert.ok(tab.textContent.includes('뉴스'))
    assert.ok(root.querySelectorAll('.sm-detail-group').length >= 2)
    button('0번 처음으로').click()
    await nextTick()
    assert.ok(root.querySelector('.sm-widget-columns'))
    assert.equal(root.querySelector('.sm-others > button').getAttribute('aria-expanded'), 'true', '돌아오면 더 보기가 펼친 그대로')
    await choose('쇼핑')
    assert.ok(root.querySelector('.sm-detail-heading'))
    button('0번 처음으로').click()
    await nextTick()
    assert.ok([...root.querySelectorAll('button')].every(el => el.getAttribute('aria-label')))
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

  await t.test('T-28 메타 재수집은 고정하고 새로 고침·주소·명령 후 revision만 반영한다', async () => {
    const data = await collectPage({ doc: await loadFixture(t, 'portal-header-shortcuts') })
    data.meta.pageUrl = 'https://example.test/first'
    await mount(data)
    const title = () => root.querySelector('.sm-widget-list strong').textContent
    const oldTitle = title()
    const change = text => ({ ...data.meta, widgets: data.meta.widgets.map(widget => widget.kind === 'list'
      ? { ...widget, items: widget.items.map(item => ({ ...item, title: text })) } : widget) })
    app._instance.props.meta = change('자동 변경은 보이지 않아요')
    await nextTick()
    assert.equal(title(), oldTitle)
    button('새로 고침').click()
    assert.equal(refreshes, 1)
    assert.deepEqual(commands, [])
    app._instance.props.meta = change('직접 새로 읽은 기사')
    await nextTick()
    assert.equal(title(), '직접 새로 읽은 기사')
    app._instance.props.meta = { ...change('주소가 바뀐 기사'), pageUrl: 'https://example.test/second' }
    await nextTick()
    assert.equal(title(), '주소가 바뀐 기사')
    app._instance.props.meta = { ...change('명령 뒤에 읽은 기사'), pageUrl: 'https://example.test/second', revision: 3 }
    await nextTick()
    assert.equal(title(), '명령 뒤에 읽은 기사')
  })

  await t.test('T-28 저장 탭은 OPEN 없이 바꾸고 미저장 탭만 실행하며 번호 6부터 이어 붙인다', async () => {
    const data = await collectPage({ doc: await loadFixture(t, 'portal-header-shortcuts') })
    const list = data.meta.widgets.find(widget => widget.role === 'headline')
    list.tabIds = ['news-tab', 'sports-tab', 'empty-tab']
    data.model.actions.push(...list.tabIds.map((id, i) => ({ id, label: ['뉴스', '스포츠', '연예'][i] })))
    data.meta.selectedTabs = ['news-tab']
    data.meta.tabItems = {
      'news-tab': list.items,
      'sports-tab': list.items.map((item, i) => ({ ...item, id: `sport-${i}`, title: `스포츠 기사 ${i}` })),
    }
    await mount({ ...data, interests: { topics: ['sports'] } })
    assert.equal(root.querySelector('.sm-widget-list strong').textContent, '스포츠 기사 0')
    button('뉴스').click()
    await nextTick()
    assert.equal(root.querySelector('.sm-widget-list strong').textContent, list.items[0].title)
    button('스포츠').click()
    await nextTick()
    assert.equal(await controls.resolveNumber(6, 'OPEN'), 'sport-0')
    assert.deepEqual([...root.querySelectorAll('.sm-widget-list .sm-action-no')].map(el => +el.textContent),
      Array.from({ length: Math.min(8, list.items.length) }, (_, i) => 6 + i))
    assert.deepEqual(commands, [])
    button('연예').click()
    assert.deepEqual(commands, [{ action: 'OPEN', target: 'empty-tab' }])
    assert.ok([...root.querySelectorAll('button')].every(el => el.getAttribute('aria-label')))
  })

  await t.test('T-29 실시간 순위 카드는 1~5위를 변동 표시와 함께 번호 없이 보여 준다', async () => {
    const data = await collectPage({ doc: await loadFixture(t, 'easy-widgets') })
    const rank = data.meta.widgets.find(widget => widget.kind === 'rank')
    rank.title = '실시간 트렌드'
    rank.rank = { ...rank.rank, nextId: null, items: Array.from({ length: 7 }, (_, i) =>
      ({ no: i + 1, text: `가상 순위 ${i + 1}`, trend: ['up', 'down', 'new', ''][i % 4], id: null,
        href: i === 4 ? '' : `https://example.test/trend/${i + 1}` })) }
    await mount(data)
    const lines = [...root.querySelectorAll('.sm-rank-line')]
    assert.deepEqual(lines.map(line => line.querySelector('.sm-rank-pill').textContent), ['1위', '2위', '3위', '4위', '5위'])
    // T-30: 주소가 있는 줄은 번호 버튼으로 눌러 연다. 주소 없는 줄은 보기 전용.
    const buttons = [...root.querySelectorAll('.sm-rank-open')]
    assert.equal(buttons.length, 4)
    assert.match(buttons[0].getAttribute('aria-label'), /^\d+번 1위 가상 순위 1, 오름$/)
    buttons[0].click()
    assert.deepEqual(commands.at(-1), { action: 'OPEN', target: 'rank:1' })
    assert.equal(root.querySelector('.sm-rank-trend.is-up').getAttribute('aria-hidden'), 'true')
    assert.equal(root.querySelector('.sm-rank h2').textContent, '실시간 트렌드')
  })

  await t.test('T-31 첫 조작 뒤 순위와 내 계정 번호를 고정하고 명시적 변경 때 다시 잰다', async () => {
    const previousStyle = globalThis.getComputedStyle
    const previousObserver = globalThis.ResizeObserver
    let resize
    globalThis.getComputedStyle = () => ({ paddingBottom: '0' })
    globalThis.ResizeObserver = class {
      constructor(callback) { resize = callback }
      observe() {}
      disconnect() {}
    }
    try {
      const data = await collectPage({ doc: await loadFixture(t, 'portal-header-shortcuts') })
      data.meta.pageUrl = 'https://example.test/first'
      const list = data.meta.widgets.find(widget => widget.role === 'headline')
      list.tabIds = ['news-tab', 'sports-tab', 'empty-tab']
      data.model.actions.push(...list.tabIds.map((id, i) => ({ id, label: ['뉴스', '스포츠', '연예'][i] })))
      data.meta.selectedTabs = ['news-tab']
      data.meta.tabItems = {
        'news-tab': list.items,
        'sports-tab': list.items.map((item, i) => ({ ...item, id: `sport-${i}`, title: `스포츠 기사 ${i}` })),
      }
      data.meta.widgets.push({ key: 'trend', kind: 'rank', title: '실시간 트렌드', role: 'info',
        tabIds: [], rank: { items: Array.from({ length: 10 }, (_, i) => ({
          no: i + 1, text: `순위 ${i + 1}`, href: `https://example.test/trend/${i + 1}`,
        })) } })
      await mount(data)
      const count = () => root.querySelectorAll('.sm-rank-line').length
      const account = () => root.querySelector('.sm-account-actions button')
      const accountNo = () => +account().querySelector('.sm-action-no').textContent
      const accountId = data.meta.accounts.find(id => data.model.actions.find(action => action.id === id)?.label === '로그인')
      // 각 줄을 50px로 가정하고, 왼쪽 기사 높이만 바꾸어 실제 측정 경로를 실행한다.
      let targetRows = 5
      const measure = async () => {
        const main = root.querySelector('.sm-widget-main > .sm-widget')
        const rank = root.querySelector('.sm-widget-side > .sm-rank')
        const lines = rank.querySelector('.sm-rank-list')
        lines.getBoundingClientRect = () => ({ height: count() * 50 - 10, bottom: count() * 50 })
        rank.getBoundingClientRect = () => ({ bottom: count() * 50 })
        rank.parentElement.lastElementChild.getBoundingClientRect = () => ({ bottom: count() * 50 + 100 })
        main.lastElementChild.getBoundingClientRect = () => ({ bottom: targetRows * 50 + 100 })
        main.dispatchEvent(new dom.window.Event('load'))
        for (let step = 0; step < 4; step += 1) await nextTick()
      }
      await measure()
      assert.equal(count(), 5)
      const originalNo = accountNo()
      button('스포츠').click()
      await nextTick()
      targetRows = 6
      await measure()
      assert.equal(count(), 5)
      assert.equal(accountNo(), originalNo)
      assert.equal(await controls.resolveNumber(originalNo, 'OPEN'), accountId)
      button('연예').click()
      app._instance.props.meta = { ...data.meta, revision: 1 }
      await nextTick()
      await measure()
      assert.equal(count(), 5, '미저장 탭 실행 후 재수집도 줄 수를 유지한다')
      assert.equal(accountNo(), originalNo)

      button('새로 고침').click()
      app._instance.props.meta = { ...data.meta, revision: 2 }
      await nextTick()
      await measure()
      assert.equal(count(), 6, '새로 고침은 다시 측정한다')
      assert.equal(accountNo(), originalNo + 1)

      await controls.resolveNumber(accountNo(), 'OPEN')
      targetRows = 7
      await measure()
      assert.equal(count(), 6, '음성 번호 조작도 고정한다')
      app._instance.props.meta = { ...data.meta, pageUrl: 'https://example.test/second', revision: 3 }
      await nextTick()
      await measure()
      assert.equal(count(), 7, '주소 변경은 다시 측정한다')

      account().click()
      targetRows = 8
      await measure()
      assert.equal(count(), 7, '번호 버튼 클릭도 고정한다')
      resize([{ contentRect: { width: 1200 } }])
      await measure()
      assert.equal(count(), 8, '같은 넓은 화면 구간의 폭 변경도 다시 측정한다')

      root.querySelector('.sm-page-search input').dispatchEvent(new dom.window.KeyboardEvent('keydown', { bubbles: true, key: 'a' }))
      targetRows = 9
      await measure()
      assert.equal(count(), 8, '키보드 조작도 고정한다')
      button('글자 키우기').click()
      await measure()
      assert.equal(count(), 9, '글자 배율 변경은 다시 측정한다')
    } finally {
      if (previousStyle) globalThis.getComputedStyle = previousStyle
      else delete globalThis.getComputedStyle
      if (previousObserver) globalThis.ResizeObserver = previousObserver
      else delete globalThis.ResizeObserver
    }
  })

  await t.test('T-28 고대비·좁은 폭의 배치와 입체 버튼·말줄임 CSS를 확인한다', async () => {
    const style = dom.window.document.createElement('style')
    style.textContent = styles
    dom.window.document.head.append(style)
    try {
      const data = await collectPage({ doc: await loadFixture(t, 'portal-header-shortcuts') })
      await mount(data)
      const css = selector => dom.window.getComputedStyle(root.querySelector(selector))
      assert.match(css('.sm-service').boxShadow, /4px/)
      assert.equal(css('.sm-stock-list strong').whiteSpace, 'nowrap')
      assert.equal(css('.sm-stock-list strong').textOverflow, 'ellipsis')
      assert.equal(css('.sm-service-grid').gridAutoRows, '1fr')
      const id = data.meta.shortcuts[0]
      recommendationItems.value = [{ id, reason: '화면 위쪽의 주요 버튼이에요' }]
      await nextTick()
      assert.equal(root.querySelector('.sm-service-reason'), null)
      app._instance.props.settings = { high_contrast: true, font_scale: 2 }
      await nextTick()
      assert.equal(css('.sm-widget-columns').gridTemplateColumns, 'minmax(0px, 1fr)')
      assert.equal(css('.sm-service').boxShadow, 'none')
      assert.equal(css('.sm-service').borderTopWidth, '3px')
      assert.equal(css('.sm-service').borderTopColor, 'rgb(255, 255, 255)')
      assert.match(styles, /prefers-reduced-motion: reduce/)
    } finally { style.remove() }
  })
})
