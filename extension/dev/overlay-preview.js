import { collectPage } from '../src/content/collect/index.js'
import { openOverlay, closeOverlay, isOverlayOpen, updateOverlay } from '../src/content/mount.js'
import { runCommand } from '../src/content/executor.js'

const fixtures = import.meta.glob('../src/content/collect/fixtures/*.html', {
  query: '?raw',
  import: 'default',
})
const requested = new URLSearchParams(location.search).get('f') ?? 'public'
const loadFixture = fixtures[`../src/content/collect/fixtures/${requested}.html`]
const interestOptions = [null, { mode: 'manual', topics: ['news', 'weather', 'finance'] },
  { mode: 'manual', topics: ['shopping', 'blog'] }]
let interestIndex = Number(new URLSearchParams(location.search).get('interests')) || 0
let currentPage

async function showOverlay() {
  if (isOverlayOpen()) return
  const page = await collectPage()
  page.meta.interests = interestOptions[interestIndex] ?? null
  currentPage = page
  openOverlay(page, closeOverlay, command => runCommand(command, {
    openOverlay: showOverlay,
    closeOverlay,
  }))
}

async function preview() {
  if (!loadFixture) {
    document.body.textContent = '미리보기 자료를 찾지 못했어요. 주소의 f 값을 public, portal, news 중 하나로 바꿔 주세요.'
    return
  }
  const html = await loadFixture()
  const fixture = new DOMParser().parseFromString(html, 'text/html')
  // 수집 제외 테스트용 가짜 호스트를 지워 실제 미리보기 호스트와 충돌하지 않게 한다.
  fixture.getElementById('screenmate-root')?.remove()
  document.title = fixture.title
  const theme = fixture.querySelector('meta[name="theme-color"]')
  if (theme) document.head.append(document.importNode(theme, true))
  for (const style of fixture.querySelectorAll('style')) document.head.append(document.importNode(style, true))
  const body = document.importNode(fixture.body, true)
  document.body.replaceChildren(...body.childNodes)

  // 원래 화면으로 돌아간 뒤에도 Alt+S로 같은 자료를 다시 볼 수 있다.
  document.addEventListener('keydown', event => {
    if (event.altKey && event.key.toLowerCase() === 's') {
      event.preventDefault()
      if (isOverlayOpen()) closeOverlay()
      else void showOverlay()
    }
  })
  await showOverlay()
  const params = new URLSearchParams(location.search)
  const shadow = document.getElementById('screenmate-root').shadowRoot
  const controls = document.createElement('div')
  controls.style.cssText = 'position:fixed;right:52px;bottom:4px;z-index:1;pointer-events:auto;background:white;color:#171717;padding:8px;font:20px sans-serif;max-width:90vw;display:flex;flex-wrap:wrap;gap:8px'
  const fixtureSelect = document.createElement('select')
  fixtureSelect.setAttribute('aria-label', '미리보기 자료')
  for (const path of Object.keys(fixtures)) {
    const name = path.split('/').at(-1).replace('.html', '')
    fixtureSelect.add(new Option(name, name, false, name === requested))
  }
  fixtureSelect.addEventListener('change', () => {
    const url = new URL(location.href)
    url.searchParams.set('f', fixtureSelect.value)
    url.searchParams.set('interests', interestIndex)
    location.href = url.href
  })
  const interestSelect = document.createElement('select')
  interestSelect.setAttribute('aria-label', '미리보기 관심사')
  ;['관심사 없음', '뉴스 · 날씨 · 증권', '쇼핑 · 블로그'].forEach((label, index) => {
    interestSelect.add(new Option(label, index, false, index === interestIndex))
  })
  interestSelect.addEventListener('change', () => {
    interestIndex = Number(interestSelect.value)
    currentPage = { ...currentPage, meta: { ...currentPage.meta, interests: interestOptions[interestIndex] } }
    updateOverlay(currentPage)
  })
  for (const select of [fixtureSelect, interestSelect]) select.style.cssText = 'font:inherit;min-height:48px;max-width:100%'
  controls.append(fixtureSelect, interestSelect)
  shadow.append(controls)
  const width = Number(params.get('w'))
  if (width >= 240) {
    const overlay = shadow.querySelector('.sm-overlay')
    overlay.style.width = `${width}px`
    overlay.style.maxWidth = '100%'
  }
  const scale = Math.min(2, Math.max(1, Number(params.get('scale')) || 1))
  const { nextTick } = await import('vue')
  await nextTick()
  for (let step = 1; step <= Math.round((scale - 1) * 10); step += 1) {
    shadow.querySelector('[aria-label="글자 키우기"]').click()
    await nextTick()
  }
}

void preview().catch(() => {
  document.body.textContent = '미리보기 화면을 준비하지 못했어요. 개발 서버를 다시 확인해 주세요.'
})
