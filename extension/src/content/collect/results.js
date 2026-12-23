import { getLabel, normalizeText, readVisibleText } from './label.js'
import { maskText } from './mask.js'
import { isNoise } from './noise.js'
import { isShareLabel, itemType, majorityType, withoutDuration } from './kinds.js'

const queryNames = ['q', 'query', 'keyword', 'searchkeyword', 'searchword', 'kwd', 'srchwrd', 'search']
const outside = 'header, footer, nav, [role="banner"], [role="contentinfo"], [role="navigation"], dialog, [role="dialog"], [aria-modal="true"], [role="tooltip"], [class*="tooltip"], [class*="layer-tip"], #screenmate-root'
const secondaryClass = /(?:^|[\s_-])(?:writer|author|cp|press|source|channel|docinfo|desc|thumb|subinfo)(?:$|[\s_-])/i
const titleSelector = 'strong, h3, h4, h5, dt, [class*="tit"]'
const hostName = /^(?:[\w-]+\.)+(?:com|net|org|kr|io|wiki|tv|me|be)(?:[/\s]|$)/i
const controlName = /^(?:i|안내|i\s*안내|닫기|문의|신청(?:하기)?|신규\s*등록|전체\s*보기|확대|축소|(?:정확도|최신|오래된|거리|재생|인기|추천|평점|등록)순|(?:이전|다음)(?:\s*페이지)?|\d+|.*더\s*보기|.*(?:이용\s*약관|개인\s*정보\s*처리\s*방침))$/

// 입력칸의 값은 읽지 않고 주소와 검색칸 유무로만 판단한다. 검색어는 저장하거나 돌려주지 않는다.
export function isSearchPage(doc, inputs = []) {
  const { pathname, search } = doc.location
  if (/\/search(?:\/|$|\.)/i.test(pathname)) return true
  return inputs.some(input => input.kind === 'search' && !input.sensitive)
    && [...new URLSearchParams(search)].some(([name, value]) => queryNames.includes(name.toLowerCase()) && value.trim())
}

// 검색 결과는 구역이 하나씩 늦게 뜬다. 연 뒤에는 화면을 바꾸지 않으므로, 링크 수가 멈출 때까지 잠깐 기다렸다가 읽는다.
export async function waitForResults(doc, { active = () => true, limit = 2500, quiet = 600, step = 150,
  sleep = ms => new Promise(resolve => setTimeout(resolve, ms)) } = {}) {
  const hasInput = doc.querySelector('input[type="search"], input[type="text"], input:not([type])')
  if (!isSearchPage(doc, hasInput ? [{ kind: 'search' }] : [])) return
  let count = -1
  let still = 0
  for (let spent = 0; spent < limit && active();) {
    // 뒤에 열어 둔 탭에서는 사이트가 나머지 구역을 불러오지 않는다. 탭이 보일 때부터 시간을 센다.
    if (doc.visibilityState === 'hidden') { await sleep(step); continue }
    spent += step
    // 상단 메뉴만 있거나 결과가 아직 없을 때는 제한 시간까지 첫 결과를 기다린다.
    const next = doc.querySelectorAll('a[href]:not(header *, nav *, footer *, #screenmate-root *)').length
    still = next === count ? still + step : 0
    count = next
    if (next > 0 && still >= quiet) return
    await sleep(step)
  }
}

function shownByLayout(el) {
  const win = el.ownerDocument.defaultView
  for (let node = el; node; node = node.parentElement) {
    const style = win.getComputedStyle(node)
    if (node.hidden || node.getAttribute('aria-hidden') === 'true' || isNoise(node)
      || style.display === 'none' || ['hidden', 'collapse'].includes(style.visibility)) return false
  }
  return true
}

// 검색 결과를 원래 페이지의 구역 제목과 순서대로 읽는다. 한 결과의 사진·출처·요약 링크는 제목 하나로 묶는다.
export function collectResults({ doc, options, tag, exclude = new Set(), rankTitle = '' }) {
  const headings = [...doc.querySelectorAll('h2, h3')]
    .filter(el => normalizeText(el.textContent) && !el.closest('a, li, article') && shownByLayout(el))
  const read = el => maskText(normalizeText(readVisibleText(el, options)))
  // 검색어를 굵게 표시한 조각 때문에 "스페인 을 만나면"처럼 띄어 읽히지 않게 이어 붙인다.
  const readTight = el => [...el.childNodes].map(node => node.nodeType === 3 ? node.nodeValue
    : node.nodeType !== 1 || !options.isVisible(node) ? ''
      : node.matches('b, em, mark, strong') ? readTight(node) : ` ${readTight(node)} `).join('')
  const pageAddress = doc.location.href.replace(/#.*$/, '')
  const pagePath = doc.location.origin + doc.location.pathname
  const regionOf = link => {
    for (let box = link.parentElement; box && box !== doc.body; box = box.parentElement) {
      const inside = headings.filter(heading => box.contains(heading))
      const heading = inside.filter(item => item.compareDocumentPosition(link) & 4).at(-1)
      // 큰 컨테이너에서는 이웃 구역의 중첩 제목을 가져오지 않는다.
      if (inside.length > 3 && heading?.parentElement !== box) return null
      if (heading) return { box, heading }
    }
    return null
  }
  const groups = new Map()
  const skipped = new Set()
  const cells = new Map()
  const links = [...doc.body.querySelectorAll('a[href]')].filter(link => /^https?:/i.test(link.href)
    && link.href.replace(/#.*$/, '') !== pageAddress && !link.closest(outside) && !exclude.has(link)
    && options.isVisible(link))
  const isTitle = link => !secondaryClass.test(link.getAttribute('class') ?? '')
    && Boolean(link.closest(titleSelector) || link.querySelector(titleSelector) || /tit/i.test(link.className))
  for (const link of links) {
    const label = maskText(getLabel(link, options))
    if (isShareLabel(label)) continue
    const region = regionOf(link)
    // 제목 줄에 붙은 더보기·정렬·안내는 결과가 아니다.
    if (controlName.test(label)) continue
    const heading = region ? normalizeText(region.heading.textContent) : ''
    if (rankTitle && heading === rankTitle) continue
    // 같은 검색 화면 안에서 종류만 바꾸는 짧은 단추(블로그·카페 등)는 결과가 아니라 거르기 단추다.
    if (!/검색/.test(heading) && Array.from(label).length <= 5 && link.origin + link.pathname === pagePath) continue
    let cell = link.closest('li, article, figure, [role="listitem"]')
    if (!cell || (region && !region.box.contains(cell))) {
      cell = link
      while (cell.parentElement && cell.parentElement !== region?.box && cell.parentElement !== doc.body) {
        const titles = new Set(links.filter(item => cell.parentElement.contains(item) && isTitle(item)).map(item => item.href))
        if (titles.size > 1 || headings.some(heading => cell.parentElement.contains(heading))) break
        cell = cell.parentElement
      }
    }
    if (!cells.has(cell)) cells.set(cell, { region, links: [] })
    cells.get(cell).links.push({ el: link, label })
  }
  const seen = new Set()
  for (const [cell, { region, links: found }] of cells) {
    const title = region ? maskText(normalizeText(region.heading.textContent)).slice(0, 80) : ''
    const nameOf = ({ el, label }) => {
      const part = el.querySelector(titleSelector)
      const source = part && options.isVisible(part) && read(part) ? part : el
      const text = source.querySelector('b, em, mark') ? maskText(normalizeText(readTight(source))) : source === el ? label : read(part)
      return withoutDuration(text || label)
    }
    const usable = found.map(item => ({ ...item, name: nameOf(item), title: isTitle(item.el),
      secondary: secondaryClass.test(item.el.getAttribute('class') ?? '') || hostName.test(nameOf(item)) }))
      .filter(item => item.name && !/^(?:재생\s*시간\s*)?[\d:\s]+$/.test(item.name))
    const strong = usable.filter(item => item.title && !item.secondary)
    const plain = usable.filter(item => !item.secondary)
    const pool = strong.length ? strong : plain.length ? plain : usable
    // 제목이 있는 칸에서는 가장 긴 제목이 결과이고, 짧은 이름(채널·출처)은 결과로 세지 않는다.
    const sorted = [...pool].sort((a, b) => b.name.length - a.name.length)
    const kept = strong.length ? sorted.filter((item, i) => !i || item.name.length >= 12) : pool
    const image = [...cell.querySelectorAll('img')].find(img => options.isVisible(img)
      && img.getBoundingClientRect().width >= 60 && /^https?:/i.test(img.currentSrc || img.src))
    const keptAddresses = new Set(kept.map(item => item.el.href))
    for (const item of found) if (!kept.some(one => one.el === item.el)
      && (strong.length || keptAddresses.has(item.el.href))) skipped.add(item.el)
    for (const item of [...kept].sort((a, b) => a.el.compareDocumentPosition(b.el) & 4 ? -1 : 1)) {
      const key = title.replace(/\s/g, '')
      const sameWord = /검색어/.test(title) && groups.get(key)?.items.some(one => one.title === item.name)
      if (seen.has(item.el.href) || sameWord) { skipped.add(item.el); continue }
      seen.add(item.el.href)
      const kind = itemType(item.el, { box: cell, title })
      if (!groups.has(key)) groups.set(key, { title, items: [] })
      groups.get(key).items.push({ id: tag(item.el, 'a'), title: item.name, type: kind.type, duration: kind.duration,
        ...(kind.price ? { price: kind.price } : {}), source: '', image: image ? image.currentSrc || image.src : null })
    }
  }
  const list = [...groups.values()].map(group => ({ ...group, type: majorityType(group.items) }))
  for (const group of list) if (!group.title) group.untitled = true
  for (const group of list) group.title ||= { product: '쇼핑', video: '동영상', article: '기사' }[group.type] ?? '검색 결과'
  return { groups: list, skippedIds: [...skipped].map(el => el.getAttribute('data-sm-id')).filter(Boolean) }
}
