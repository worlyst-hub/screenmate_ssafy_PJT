import { contentKey } from '../../shared/content-key.js'
import { validatePageModel } from '../../shared/schema.js'
import { findMainRoot } from './root.js'
import { isVisible as defaultIsVisible } from './visible.js'
import { isNoise, isAdvertisement } from './noise.js'
import { pickSiteColor, pickSitePalette } from './color.js'
import { actionIcon, shortcutElements } from './icons.js'
import { collectInfo } from './info.js'
import { collectWidgets, linkWidgets } from './widgets.js'
import { getLabel, normalizeText, readVisibleText, stripSelectionState } from './label.js'
import { actionSelector, classify } from './classify.js'
import { tagElement } from './tag.js'
import { maskText } from './mask.js'
import { groupActions, ownHeading, headingText, wrapsManySections } from './sections.js'
import { collectMenus } from './menus.js'
import { itemType } from './kinds.js'
import { collectResults, isSearchPage } from './results.js'
import { isAccountLabel, sectionRole } from './roles.js'
import { isCarouselControl } from './carousel.js'
import { groupSections, sectionActionLimit } from '../view/easyView.js'

const cleanText = text => maskText(normalizeText(text)).slice(0, 1000)
const ACTION_LIMIT = 200
const navigationSelector = 'header, footer, nav, [role="banner"], [role="contentinfo"], [role="navigation"]'

function isNavigation(el, label) {
  if (el.closest(navigationSelector)) return true
  if (el.matches('button, [role="button"], input[type="button"], input[type="submit"], input[type="reset"], summary')
    && (el.hasAttribute('aria-haspopup') || el.hasAttribute('aria-expanded'))) return true
  return el.matches('a[href], [role="link"]')
    && (/^(?:본문|(?:주\s*)?콘텐츠|메뉴).*?(?:바로\s*가기|건너뛰기)$|^skip\s+(?:to|navigation)/i.test(label)
      || /(?:^|\s)skip(?:-link|_link)?(?:\s|$)/i.test(el.className))
}

function isCloseAction(el, label) {
  const names = [label, el.getAttribute('aria-label'), el.getAttribute('title')]
  return names.some(name => /닫기$|^(?:close|dismiss)(?:\s|$)|^[×✕✖x]$/i.test(name ?? ''))
    || el.matches('[data-dismiss="modal"], [data-bs-dismiss="modal"]')
}

function isScreenControl(el, label, options) {
  return ['aria-expanded', 'aria-haspopup', 'aria-pressed'].some(name => el.hasAttribute(name))
    || /^(?:위로\s*이동|맨\s*위로(?:\s*이동)?|top)$/i.test(label)
    || /(?:펼치기|펼침|접기|접힘|열기|더보기\s*닫기|설정|편집|새로고침|재생|일시\s*정지|정지|(?:이전|다음)(?:\s*(?:페이지|목록|슬라이드))?|도움말(?:\s*보기)?)$/.test(label)
    || /(?:글자\s*크기|화면\s*크기|다크\s*모드|언어\s*선택)$/.test(label)
    || /layer|toggle|setting|fold/i.test(`${el.id} ${el.getAttribute('class') ?? ''}`)
    || isCarouselControl(el, label, options)
}

// 온도(°, ℃)와 날씨 낱말, 또는 지수·종목 이름과 등락률(%)이 함께 있는 짧은 링크
function isInfoLabel(label = '') {
  if (Array.from(label).length > 60) return false
  const weather = /-?\d+(?:\.\d+)?\s*(?:°|℃|˚C)/.test(label)
    && /맑음|흐림|구름|비|눈|소나기|최저|최고|미세/.test(label)
  const stock = /\d[\d,]*(?:\.\d+)?/.test(label) && /[+-]?\d+(?:\.\d+)?\s*%/.test(label)
    && /코스피|코스닥|나스닥|다우|환율|상승|하락|보합/.test(label)
  return weather || stock
}

function blockText(block) {
  if (block.type === 'list') return block.items.join('\n')
  if (block.type === 'table') return block.rows.map(row => row.join('\t')).join('\n')
  return block.text ?? block.alt
}

function hasOwnContent(el, options) {
  for (const child of el.childNodes) {
    if (child.nodeType === 3 && normalizeText(child.nodeValue)) return true
    if (child.nodeType !== 1 || child.matches(actionSelector)
      || child.matches('input, textarea, select') || isNoise(child)
      || !options.isVisible(child)) continue
    if (hasOwnContent(child, options)) return true
  }
  return false
}

function listItemText(item, options) {
  const read = node => cleanText(readVisibleText(node, options))
  const text = read(item)
  const title = Array.from(item.children).find(child => options.isVisible(child)
    && !isNoise(child))
  const heading = title ? read(title) : ''
  const description = title?.nextElementSibling
  if (title?.matches('strong, b, h2, h3, h4, h5, h6, dt, span')
    && description?.matches('p, div, dd, span') && options.isVisible(description)
    && !isNoise(description) && read(description) && heading && text.startsWith(heading)) {
    return `${heading}: ${text.slice(heading.length).trim()}`
  }
  // 제목만 든 항목 바로 뒤에 설명을 따로 배치한 목록도 읽는다.
  const sibling = item.nextElementSibling
  // 제목 상자 하나만 든 항목(<li><div class="tit">제목</div></li>)도 제목만 있는 항목으로 본다.
  const shownChildren = Array.from(item.children)
    .filter(child => options.isVisible(child) && !isNoise(child))
  const titleOnly = !item.querySelector('p, dd, ul, ol, table')
    && shownChildren.length <= 1
    && (!shownChildren.length || read(shownChildren[0]) === text)
  if (text && titleOnly && sibling?.matches('p, div, dd, span')
    && options.isVisible(sibling) && !isNoise(sibling) && read(sibling)) {
    return `${text}: ${read(sibling)}`
  }
  return text
}

function makeBlock(el, type, options) {
  const read = node => cleanText(readVisibleText(node, options))
  if (type === 'heading' || type === 'paragraph') {
    if (!hasOwnContent(el, options)) return null
    const text = read(el)
    if (!text) return null
    if (type === 'paragraph') return { type, text }
    const level = Number(el.getAttribute('aria-level') ?? el.tagName.slice(1))
    return { type, text, level: Number.isInteger(level) ? level : 1 }
  }

  if (type === 'list') {
    const items = Array.from(el.children)
      .filter(child => child.tagName === 'LI' && options.isVisible(child) && !isNoise(child))
    const linksOnly = items.filter(item => {
      const links = Array.from(item.querySelectorAll('a[href], [role="link"]'))
        .filter(link => options.isVisible(link) && !isNoise(link))
      return links.length === 1 && read(item) === read(links[0])
    })
    if (!items.length || linksOnly.length / items.length >= 0.6) return null
    const texts = items.slice(0, 20)
      .map(item => Array.from(listItemText(item, options)).slice(0, 120).join('')).filter(Boolean)
    return texts.length ? { type, items: texts } : null
  }

  if (type === 'table') {
    const rows = Array.from(el.rows)
      .filter(row => options.isVisible(row) && !isNoise(row))
      .slice(0, 20)
      .map(row => Array.from(row.cells)
        .filter(cell => options.isVisible(cell) && !isNoise(cell))
        .slice(0, 8).map(read))
      .filter(row => row.length)
    return rows.length ? { type, rows } : null
  }

  if (type === 'image') {
    if (el.closest('a[href], [role="link"]')) return null
    const rect = el.getBoundingClientRect()
    const alt = cleanText(el.getAttribute('alt'))
    return alt && rect.width >= 48 && rect.height >= 48 ? { type, alt } : null
  }
  return null
}

function describeInput(el, options) {
  const labels = Array.from(el.labels ?? [])
  const explicit = labels.filter(label => label.htmlFor === el.id && el.id)
  const wrapping = labels.filter(label => label.contains(el))
  const candidates = [
    ...explicit.map(label => readVisibleText(label, options)),
    ...wrapping.map(label => readVisibleText(label, options)),
    el.getAttribute('aria-label'), el.getAttribute('placeholder'),
    el.getAttribute('title'), el.getAttribute('name'),
  ]
  const label = candidates.map(normalizeText).find(Boolean) ?? ''
  const type = el.tagName === 'INPUT' ? el.type : el.tagName.toLowerCase()
  const searchName = `${label} ${el.getAttribute('name') ?? ''} ${el.getAttribute('placeholder') ?? ''}`
  let kind = type
  if (type !== 'password' && (type === 'search' || el.getAttribute('role') === 'searchbox'
    || /검색|search|query/i.test(searchName))) {
    kind = 'search'
  }
  const autocomplete = (el.getAttribute('autocomplete') ?? '').split(/\s+/)
  const sensitive = type === 'password' || autocomplete.some(token => /^cc-/i.test(token))
    || /card|카드|주민|계좌|ssn|pw/i.test(`${el.getAttribute('name') ?? ''} ${el.id}`)
  return { kind, label: maskText(label).slice(0, 80), sensitive }
}

function isDialog(el) {
  if (el.matches('dialog[open]')) return true
  if (el.matches('[role="dialog"], [role="alertdialog"], [aria-modal="true"]')) return true
  if (!el.matches('div, section, aside, article')) return false
  const win = el.ownerDocument.defaultView
  if (win.getComputedStyle(el).position !== 'fixed') return false

  const rect = el.getBoundingClientRect()
  const width = win.innerWidth
  const height = win.innerHeight
  const visibleWidth = Math.max(0, Math.min(rect.right, width) - Math.max(rect.left, 0))
  const visibleHeight = Math.max(0, Math.min(rect.bottom, height) - Math.max(rect.top, 0))
  // 고정 메뉴는 제외하고, 화면 중심과 전체 면적의 20% 이상을 덮는 상자를 찾는다.
  return rect.left <= width / 2 && rect.right >= width / 2
    && rect.top <= height / 2 && rect.bottom >= height / 2
    && visibleWidth >= width * 0.35 && visibleHeight >= height * 0.25
    && visibleWidth * visibleHeight >= width * height * 0.2
}

function excludeDuplicateSlides(doc, visible, visibility, duplicates) {
  const indicesByCarousel = new Map()
  for (const el of doc.querySelectorAll('[data-swiper-slide-index]')) {
    if (!visible(el)) continue
    const carousel = el.closest('.swiper-wrapper, .swiper, .swiper-container') ?? el.parentElement
    if (!indicesByCarousel.has(carousel)) indicesByCarousel.set(carousel, new Set())
    const indices = indicesByCarousel.get(carousel)
    const index = el.getAttribute('data-swiper-slide-index')
    if (indices.has(index)) {
      duplicates.add(el)
      visibility.set(el, false)
    } else {
      indices.add(index)
    }
  }
}

function findSearchButton(input, candidates) {
  const buttons = candidates.filter(candidate => candidate.kind === 'button'
    && candidate.el.matches('button, input, [role="button"]'))
  if (input.form) {
    const submit = buttons.find(candidate => candidate.el.form === input.form
      && candidate.el.type === 'submit')
    if (submit) return submit
  }

  let ancestor = input.parentElement
  for (let depth = 0; ancestor && depth < 3; depth += 1, ancestor = ancestor.parentElement) {
    const submit = buttons.find(candidate => {
      if (!ancestor.contains(candidate.el)) return false
      const el = candidate.el
      const clues = [candidate.label, el.getAttribute('name'), el.getAttribute('aria-label'),
        el.getAttribute('title'), el.getAttribute('class')].join(' ')
      return el.type === 'submit' || /검색|search/i.test(clues)
    })
    if (submit) return submit
  }
  return null
}

function regionLabel(el, options) {
  for (let parent = el.parentElement; parent && parent.tagName !== 'BODY'; parent = parent.parentElement) {
    // 버튼이 수십 개 든 큰 틀까지 올라가면 다른 구역 제목을 빌려 오게 된다(예: "공지사항 · 로그인").
    if (parent.querySelectorAll(actionSelector).length > 40) break
    const heading = ownHeading(parent, options, el)
    const label = normalizeText(parent.getAttribute('aria-label'))
      || normalizeText(parent.getAttribute('title'))
      || headingText(heading, options)
    if (label) return maskText(label).slice(0, 80)
    if (parent.matches('section, article, aside, main, [role="region"]')) break
  }
  return ''
}

function cellLabel(el, options) {
  // 가장 가까운 칸부터 찾되 다른 링크나 구역을 만나면 이웃 글자를 빌리지 않는다.
  for (let box = el.parentElement; box; box = box.parentElement) {
    if (box.matches('ul, ol, section, aside, main, body, nav, form, [role="region"], [role="tablist"]')) break
    if (box.querySelectorAll('a[href], [role="link"]').length !== 1) break
    if (!box.matches('li, div, article, td, dd, [role="listitem"], [role="cell"]')) continue
    const rest = node => {
      if (node === el) return ''
      if (node.nodeType === 3) return node.nodeValue
      if (node.nodeType !== 1 || !options.isVisible(node) || isNoise(node)
        || node.matches('input, textarea, select')) return ''
      if (!node.contains(el)) return readVisibleText(node, options)
      return Array.from(node.childNodes, rest).join(' ')
    }
    const text = maskText(normalizeText(rest(box)))
    if (text) return text
  }
  return ''
}

// 같은 부모 아래 태그와 글자가 같은 두 칸이면 넘겨 보기 목록이 만든 복제 칸이다.
function isClonedCell(first, el) {
  let cell = el
  while (cell.parentElement && !cell.parentElement.contains(first)) cell = cell.parentElement
  const original = Array.from(cell.parentElement?.children ?? []).find(child => child.contains(first))
  return Boolean(original) && cell !== el && original !== first && original !== cell
    && original.tagName === cell.tagName
    && normalizeText(original.textContent) === normalizeText(cell.textContent)
}

function readerLabel(el, options) {
  const win = el.ownerDocument.defaultView
  // 크기나 위치로만 숨긴 링크 내부 글자를 읽되, 명시적 숨김과 입력값은 제외한다.
  const read = (node, readerOnly = false) => {
    if (node.nodeType === 3) return readerOnly ? node.nodeValue : ''
    if (node.nodeType !== 1 || node.hidden || node.getAttribute('aria-hidden') === 'true'
      || node.matches('input, textarea, select') || isNoise(node)) return ''
    const style = win.getComputedStyle(node)
    if (style.display === 'none' || ['hidden', 'collapse'].includes(style.visibility)
      || style.opacity === '0') return ''
    const hiddenByLayout = readerOnly || !options.isVisible(node)
    return Array.from(node.childNodes, child => read(child, hiddenByLayout)).join(' ')
  }
  return maskText(normalizeText(read(el)))
}

function advertisementTabs(candidates, options) {
  const excluded = new Set()
  const rows = new Map()
  // 구역 제목과 이름이 같은 링크는 제목 태그 밖에 있어도 내용이 아니라 제목으로 본다.
  const headingNames = new Set(Array.from(candidates[0]?.el.ownerDocument.querySelectorAll('h2, h3, h4') ?? [],
    heading => normalizeText(heading.textContent)).filter(Boolean))
  for (const { el } of candidates) {
    const row = el.closest('[role="tablist"]') ?? (el.matches('[role="tab"]') ? el.parentElement : null)
    if (!row) continue
    if (!rows.has(row)) {
      let onlyAds = false
      for (let box = row.parentElement; box && !box.matches('body, html'); box = box.parentElement) {
        const content = Array.from(box.querySelectorAll('a[href], [role="link"]')).filter(link => {
          if (row.contains(link) || link.matches('[role="tab"]') || link.closest('[role="tablist"]')
            || link.closest('h1, h2, h3, h4, h5, h6, [role="heading"]')
            || link.querySelector('h1, h2, h3, h4, h5, h6, [role="heading"]')
            || headingNames.has(normalizeText(link.textContent))) return false
          return !isCarouselControl(link, getLabel(link, options), options)
        })
        if (content.length) {
          onlyAds = content.every(link => {
            for (let parent = link; parent && box.contains(parent); parent = parent.parentElement) {
              if (isAdvertisement(parent)) return true
            }
            return false
          })
          break
        }
        if (box.matches('section, article, aside, main, [role="region"]')) break
      }
      rows.set(row, onlyAds)
    }
    if (rows.get(row)) excluded.add(el)
  }
  return excluded
}

// keep(candidate)가 참인 버튼(바로가기·계정·검색)은 이름을 그대로 두고, 겹치면 다른 쪽을 보완한다.
function distinguishLabels(candidates, options, keep = () => false) {
  const count = labels => {
    const counts = new Map()
    for (const label of labels) counts.set(label, (counts.get(label) ?? 0) + 1)
    return counts
  }
  const withContext = (label, context) => context
    ? `${context.slice(0, 37)} · ${label.slice(0, 40)}` : label
  const originalCounts = count(candidates.map(candidate => candidate.label))
  const labels = candidates.map(candidate => {
    if (originalCounts.get(candidate.label) <= 1 || keep(candidate)) return candidate.label
    const cell = candidate.kind === 'link' && Array.from(candidate.label).length <= 6
      ? readerLabel(candidate.el, options) || cellLabel(candidate.el, options) : ''
    return cell ? `${candidate.label} · ${cell}`.slice(0, 80)
      : withContext(candidate.label, regionLabel(candidate.el, options))
  })

  // 영역 이름까지 같으면 순번을 붙인다. 원래 이름에 순번이 있어도 충돌하지 않는다.
  const reserved = new Set(labels)
  const used = new Set()
  return labels.map(label => {
    let unique = label
    let ordinal = 2
    while (used.has(unique)) {
      const suffix = ` (${ordinal}번째)`
      unique = `${label.slice(0, 80 - suffix.length)}${suffix}`
      ordinal += 1
      if (reserved.has(unique)) unique = label
    }
    used.add(unique)
    return unique
  })
}

function pageTitle(doc, firstHeading, options) {
  const title = normalizeText(doc.title)
  if (title && title.length > 4 && !/^(?:메인|홈|home|index)$/i.test(title)) {
    return maskText(title)
  }
  const logo = Array.from(doc.querySelectorAll(
    'header img[alt], img[alt][class*="logo"], img[alt][id*="logo"], [class*="logo"] img[alt], [id*="logo"] img[alt]',
  )).find(el => options.isVisible(el) && normalizeText(el.getAttribute('alt')))
  const identity = [doc.querySelector('meta[property="og:site_name"]')?.content,
    firstHeading, logo?.getAttribute('alt')]
    .map(normalizeText).find(value => value && value.toLowerCase() !== title.toLowerCase())
  if (!identity) return maskText(title || firstHeading)
  if (!title || identity.toLowerCase().includes(title.toLowerCase())) return maskText(identity)
  return maskText(`${identity} ${title}`)
}

export async function collectPage({
  doc = document,
  isVisible = defaultIsVisible,
  now = () => new Date(),
} = {}) {
  if (!doc.body) throw new Error('읽을 본문이 없습니다')

  // 한 번 수집하는 동안만 계산 결과를 재사용한다.
  const visibility = new WeakMap()
  const duplicateSlides = new Set()
  const advertisements = new Set()
  const visible = el => {
    if (!visibility.has(el)) {
      const parentVisible = !el.parentElement || visible(el.parentElement)
      const shown = parentVisible && !duplicateSlides.has(el) && isVisible(el)
      const noisy = shown && isNoise(el)
      if (noisy && isAdvertisement(el)) advertisements.add(el)
      visibility.set(el, shown && !noisy)
    }
    return visibility.get(el)
  }
  excludeDuplicateSlides(doc, visible, visibility, duplicateSlides)
  const options = { isVisible: visible, textCache: new WeakMap() }
  const main = findMainRoot(doc, visible)
  const filter = doc.defaultView.NodeFilter
  const walker = doc.createTreeWalker(doc.body, filter.SHOW_ELEMENT, {
    acceptNode: el => visible(el) && !isNoise(el) ? filter.FILTER_ACCEPT : filter.FILTER_REJECT,
  })
  const blocks = []
  const actionCandidates = []
  const inputCandidates = []
  const navCandidates = []
  const blockParents = new Set()
  const dialogElements = new WeakMap()
  const seenLinks = new Map()
  const closedDialogs = new WeakSet()
  const dialogNames = new WeakMap()
  const blockCounts = { dialog: 0, main: 0, footer: 0 }
  let precedingHeading = ''
  let dialogHeading = ''
  let firstHeading = ''

  if (visible(doc.body) && !isNoise(doc.body)) {
    for (let el = walker.nextNode(); el; el = walker.nextNode()) {
      const dialogRoot = dialogElements.get(el.parentElement) ?? (isDialog(el) ? el : null)
      const dialog = Boolean(dialogRoot)
      if (dialog) dialogElements.set(el, dialogRoot)
      const type = classify(el)
      if (type === 'heading') {
        const heading = cleanText(readVisibleText(el, options)).slice(0, 80)
        if (dialog) dialogHeading = heading
        else precedingHeading = heading
        if (!dialog && !firstHeading && el.tagName === 'H1') firstHeading = precedingHeading
      }
      if (type === 'action') {
        if (el.matches(':disabled') || el.hasAttribute('disabled')
          || el.closest('[aria-disabled="true"]')) continue
        let label = maskText(getLabel(el, options))
        const kind = el.tagName === 'A' || el.getAttribute('role') === 'link' ? 'link' : 'button'
        const navigation = !dialog && isNavigation(el, label)
        if (dialog && isCloseAction(el, label)) {
          if (closedDialogs.has(dialogRoot)) continue
          closedDialogs.add(dialogRoot)
          if (!label || /^[×✕✖x]$/i.test(label)) label = '닫기'
        }
        if (dialog && label) {
          if (!dialogNames.has(dialogRoot)) dialogNames.set(dialogRoot, new Set())
          const names = dialogNames.get(dialogRoot)
          if (names.has(label)) continue
          names.add(label)
        }
        if (kind === 'link' && el.hasAttribute('href')) {
          const href = el.href ?? el.getAttribute('href')
          const scope = dialogRoot ?? (navigation ? 'nav' : 'body')
          if (!seenLinks.has(scope)) seenLinks.set(scope, new Map())
          const links = seenLinks.get(scope)
          if (!links.has(label)) links.set(label, new Map())
          if (links.get(label).has(href)) {
            // 위젯 수집에서도 한 목록 안의 복제 칸은 다시 살리지 않는다. 다른 목록의 같은 기사는 남긴다.
            if (isClonedCell(links.get(label).get(href), el)) visibility.set(el, false)
            continue
          }
          links.get(label).set(href, el)
        }
        const candidate = { el, label, kind, heading: dialog ? dialogHeading : precedingHeading, dialog }
        if (navigation) {
          navCandidates.push(candidate)
        } else {
          actionCandidates.push(candidate)
        }
        continue
      }
      if (type === 'input') {
        inputCandidates.push({ el, ...describeInput(el, options) })
        continue
      }

      const footer = Boolean(el.closest('footer, [role="contentinfo"]'))
      const blockGroup = dialog ? 'dialog' : footer ? 'footer' : 'main'
      if ((!dialog && !footer && !main?.contains(el)) || blockCounts[blockGroup] >= 200
        || el.closest(actionSelector)) continue
      let covered = false
      for (let parent = el.parentElement; parent; parent = parent.parentElement) {
        if (blockParents.has(parent)) {
          covered = true
          break
        }
      }
      if (covered) continue
      const block = makeBlock(el, type, options)
      if (block || type === 'list' || type === 'table') blockParents.add(el)
      if (block && blockText(block) !== (blocks.length ? blockText(blocks.at(-1).block) : null)) {
        blocks.push({ el, block, dialog, footer })
        blockCounts[blockGroup] += 1
      }
    }
  }

  // 이름 없는 검색 버튼도 연결한 뒤, 대화상자와 검색 버튼을 우선 확보한다.
  const submitButtons = new Map()
  const allCandidates = [...actionCandidates, ...navCandidates]
  const menuData = collectMenus(allCandidates)
  for (const input of inputCandidates.filter(input => input.kind === 'search' && !input.sensitive)) {
    const inputDialog = dialogElements.get(input.el)
    const submit = findSearchButton(input.el, allCandidates.filter(candidate =>
      dialogElements.get(candidate.el) === inputDialog))
    if (submit) {
      if (!submit.label) submit.label = '검색'
      submitButtons.set(input.el, submit.el)
    }
  }
  const required = new Set(submitButtons.values())
  const controls = new Set(allCandidates.filter(candidate => !candidate.dialog
    && !menuData.buttons.has(candidate.el)
    && !required.has(candidate.el) && !isAccountLabel(candidate.label)
    && !/^(?:검색|search)$/i.test(candidate.label)
    && isScreenControl(candidate.el, candidate.label, options)).map(candidate => candidate.el))
  for (const el of advertisementTabs(allCandidates.filter(candidate => !candidate.dialog), options)) {
    controls.add(el)
    visibility.set(el, false)
  }
  const iconElements = new Map(allCandidates.flatMap(candidate => {
    const icon = actionIcon(candidate.el, options)
    return icon ? [[candidate.el, icon]] : []
  }))
  const shortcuts = shortcutElements(allCandidates.filter(candidate => !controls.has(candidate.el)
    && !menuData.buttons.has(candidate.el)), iconElements, options)
  // 검색 연결을 먼저 확정한 뒤 메뉴와 넘겨 보기 조작을 분류한다.
  for (const candidate of navCandidates) {
    if (required.has(candidate.el) || shortcuts.has(candidate.el) || isAccountLabel(candidate.label)) actionCandidates.push(candidate)
  }
  // 같은 이름의 계정 버튼(예: 머리말과 본문의 "로그인")은 처음 것 하나만 남긴다.
  const accountNames = new Set()
  const eligible = actionCandidates.filter(candidate => !controls.has(candidate.el)
    && !menuData.buttons.has(candidate.el)).filter(candidate => {
    if (candidate.dialog || !isAccountLabel(candidate.label)) return true
    if (accountNames.has(candidate.label)) return false
    accountNames.add(candidate.label)
    return true
  })
  // 날씨·증시 정보 링크는 문서 순서로 최대 10개까지만 앞으로 당긴다.
  const infoLinks = new Set(eligible.filter(candidate => isInfoLabel(candidate.label))
    .slice(0, 10).map(candidate => candidate.el))
  const priority = candidate => {
    if (candidate.dialog) return 0
    // 머리말의 바로가기와 계정 버튼도 본문 버튼 한도에 밀리지 않게 한다.
    if (required.has(candidate.el) || shortcuts.has(candidate.el)
      || isAccountLabel(candidate.label)) return 1
    // 날씨·증시처럼 숫자로 된 정보 링크는 화면 오른쪽 아래에 있어도 한도 안에 들게 한다.
    if (infoLinks.has(candidate.el)) return 1
    return main?.contains(candidate.el) ? 2 : 3
  }
  const prioritized = eligible.filter(candidate => candidate.label)
    .sort((a, b) => priority(a) - priority(b))
  const firstSearch = inputCandidates.find(input => input.kind === 'search' && !input.sensitive)
  const searchElement = firstSearch && submitButtons.get(firstSearch.el)
  const body = eligible.filter(candidate => candidate.label && !candidate.dialog && candidate.el !== searchElement)
  // 이름 없는 기본 구역끼리 합쳐져도 바로가기·계정의 역할이 본문과 섞이지 않게 한다.
  const category = candidate => isAccountLabel(candidate.label) ? 'account'
    : shortcuts.has(candidate.el) ? 'shortcut' : 'body'
  const allGroups = ['body', 'shortcut', 'account'].flatMap(kind =>
    groupActions(body.filter(candidate => category(candidate) === kind), {
      ...options, roleForGroup: group => sectionRole(group, options, shortcuts),
    }))
  const groupByElement = new Map(allGroups.flatMap(group => group.candidates.map(item => [item.el, group])))
  const selected = new Set(prioritized.filter(candidate => priority(candidate) <= 1)
    .slice(0, ACTION_LIMIT).map(candidate => candidate.el))
  const counts = new Map()
  // 큰 목록이 뒤쪽 구역을 밀어내지 않도록 첫 몫을 나누고, 남은 자리는 원래 우선순위대로 채운다.
  for (const candidate of prioritized) {
    if (selected.size >= ACTION_LIMIT) break
    if (selected.has(candidate.el)) continue
    const group = groupByElement.get(candidate.el)
    const limit = ['feed', 'guide', 'directory'].includes(group?.role) ? 4 : 8
    const count = counts.get(group) ?? 0
    if (count >= limit) continue
    selected.add(candidate.el)
    counts.set(group, count + 1)
  }
  for (const candidate of prioritized) {
    if (selected.size >= ACTION_LIMIT) break
    selected.add(candidate.el)
  }
  const selectedCandidates = eligible.filter(candidate => selected.has(candidate.el))
  const searchCandidate = selectedCandidates.find(candidate => candidate.el === searchElement)
  const sectionGroups = allGroups.map(group => ({ ...group,
    candidates: group.candidates.filter(candidate => selected.has(candidate.el)),
  })).filter(group => group.candidates.length)
    .sort((a, b) => Number(!a.candidates.some(item => priority(item) === 1))
      - Number(!b.candidates.some(item => priority(item) === 1)))
  const displaySections = groupSections(sectionGroups.map(group => ({
    title: group.title, kind: group.kind, actions: group.candidates,
  })))
  const candidatesByElement = new Map(selectedCandidates.map(candidate => [candidate.el, candidate]))
  const visibleCandidates = displaySections.flatMap(section =>
    section.actions.slice(0, sectionActionLimit(section)))
  const foldedCandidates = displaySections.flatMap(section =>
    section.actions.slice(sectionActionLimit(section)))
  // 배열 자체를 화면 순서로 정렬해야 음성 번호와 no === i + 1 계약이 함께 유지된다.
  const chosen = [
    ...selectedCandidates.filter(candidate => candidate.dialog && candidate !== searchCandidate),
    ...(searchCandidate ? [searchCandidate] : []),
    ...selectedCandidates.filter(candidate => !candidate.dialog && candidate !== searchCandidate && priority(candidate) === 1),
    ...[...visibleCandidates, ...foldedCandidates].filter(candidate => priority(candidate) > 1)
      .map(candidate => candidatesByElement.get(candidate.el)),
  ]
  const bodyCandidates = chosen.filter(candidate => !candidate.dialog)
  const bodyLabels = distinguishLabels(bodyCandidates, options, candidate =>
    shortcuts.has(candidate.el) || isAccountLabel(candidate.label) || required.has(candidate.el))
  const labelsByElement = new Map(bodyCandidates.map((candidate, index) => [candidate.el, bodyLabels[index]]))
  const actionLabels = chosen.map(candidate => candidate.dialog
    ? candidate.label : labelsByElement.get(candidate.el))
  const chosenNav = navCandidates.filter(candidate => candidate.label && !required.has(candidate.el)
    && !menuData.buttons.has(candidate.el)
    && !shortcuts.has(candidate.el) && !isAccountLabel(candidate.label) && !controls.has(candidate.el)).slice(0, 30)
  const navLabels = distinguishLabels(chosenNav, options)
  const chosenBlocks = blocks.sort((a, b) => Number(b.dialog) - Number(a.dialog)
    || Number(a.footer) - Number(b.footer)).slice(0, 200)

  const oldTags = Array.from(doc.querySelectorAll('[data-sm-id]'))
  const reserved = new Set(oldTags.map(el => el.getAttribute('data-sm-id')))
  const counters = new Map()
  const used = new Set()
  const tag = (el, prefix) => {
    used.add(el)
    return tagElement(el, prefix, () => {
      let number = counters.get(prefix) ?? 0
      do {
        number += 1
      } while (reserved.has(`${prefix}${number}`))
      counters.set(prefix, number)
      reserved.add(`${prefix}${number}`)
      return number
    })
  }
  const model = {
    url: doc.location.origin + doc.location.pathname,
    title: pageTitle(doc, firstHeading, options),
    content_hash: '',
    captured_at: now().toISOString(),
    blocks: chosenBlocks.map(({ el, block }) => ({ id: tag(el, 'b'), ...block })),
    actions: chosen.map((candidate, index) => ({
      id: tag(candidate.el, 'a'),
      no: index + 1,
      kind: candidate.kind,
      label: actionLabels[index],
    })),
    inputs: inputCandidates.map(({ el, ...input }) => {
      const result = { id: tag(el, 'i'), ...input }
      const submit = submitButtons.get(el)
      if (submit && selected.has(submit)) result.submit_id = submit.getAttribute('data-sm-id')
      return result
    }),
    nav: chosenNav.map(({ el }, index) => ({ id: tag(el, 'n'), label: navLabels[index] })),
  }

  const content = [model.title, ...model.blocks.map(blockText)].join('\n')
  if (globalThis.crypto?.subtle) {
    const digest = await globalThis.crypto.subtle.digest('SHA-256', new TextEncoder().encode(content))
    model.content_hash = Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('')
  } else {
    model.content_hash = contentKey(content)
  }
  if (!validatePageModel(model).ok) throw new Error('페이지 수집 결과 형식이 올바르지 않습니다')
  const sectionContainer = group => {
    for (let box = group.box; box && box !== doc.body; box = box.parentElement) {
      // 여러 구역을 감싼 큰 section까지 올라가면 다른 구역의 제목이 카드 이름이 된다.
      if (box !== group.box && wrapsManySections(box, options)) break
      if (box.matches('section, article, [role="region"]') && box.querySelector('[role="tablist"]')) return box
    }
    return group.box
  }
  // 계정 버튼은 화면 여러 곳에서 모아 한 묶음으로 만들기 때문에, 감싼 큰 상자의 제목(예: 금융, 공지사항)을 쓰지 않는다.
  const sections = sectionGroups.map(group => ({
    title: group.role === 'account' ? '내 계정' : group.title,
    topic: group.topic,
    kind: group.kind,
    // 날씨·증시 값이 든 링크만 모인 구역은 기사 제목이 아니라 정보 구역이다.
    role: group.candidates.length && group.candidates.every(candidate => infoLinks.has(candidate.el)) ? 'info' : group.role,
    tabIds: group.candidates.filter(candidate => candidate.el.matches('[role="tab"]')
      || candidate.el.closest('[role="tablist"]') || group.title === '분류')
      .map(candidate => candidate.el.getAttribute('data-sm-id')),
    parentTitle: regionLabel(group.box, options),
    actionGroups: [...group.candidates.reduce((groups, candidate) => {
      const box = candidate.el.closest('section, article, ul, ol, [role="region"], [role="tablist"]') ?? group.box
      if (!groups.has(box)) groups.set(box, [])
      groups.get(box).push(candidate.el.getAttribute('data-sm-id'))
      return groups
    }, new Map()).values()],
    displayTitle: group.role !== 'account' && !group.topicSplit && sectionContainer(group) !== group.box
      ? maskText(sectionContainer(group).getAttribute('aria-label')
        || headingText(ownHeading(sectionContainer(group), options, group.candidates[0]?.el), options)).slice(0, 80) : '',
    actionIds: group.candidates.map(candidate => candidate.el.getAttribute('data-sm-id')),
  }))
  const sensitiveElements = inputCandidates.filter(item => item.sensitive).map(item => item.el)
  const sectionElements = sectionGroups.map(group => ({ box: sectionContainer(group),
    key: group.candidates[0]?.el.getAttribute('data-sm-id') || group.title }))
  // 우선순위 정렬로 앞에 온 body 계정 묶음보다 실제 정보 상자를 감싼 안쪽 구역을 택한다.
  const depth = el => { let count = 0; for (; el; el = el.parentElement) count += 1; return count }
  sectionElements.sort((a, b) => depth(b.box) - depth(a.box))
  const info = collectInfo(doc, options, sensitiveElements,
    sectionElements)
  const widgets = collectWidgets({ doc, groups: sectionGroups, sections, info, options, tag, sensitiveElements })
  // 날씨·증시 상자를 못 찾았어도 값이 든 정보 링크가 있으면 그 이름으로 위젯을 만든다.
  for (const widget of linkWidgets(chosen.filter(candidate => infoLinks.has(candidate.el))
    .map(candidate => ({ id: candidate.el.getAttribute('data-sm-id'), label: candidate.label })))) {
    if (!widgets.some(item => item.kind === widget.kind)) widgets.push(widget)
  }
  for (const widget of widgets.filter(widget => widget.role === 'info' && widget.sectionKey)) {
    const section = sections.find(section => section.actionIds.includes(widget.sectionKey))
    if (section && section.role === 'other') section.role = 'info'
  }
  const types = Object.fromEntries(chosen.filter(item => item.kind === 'link' && !item.dialog && category(item) === 'body')
    .map(({ el }) => [el.getAttribute('data-sm-id'), itemType(el, { box: el.closest('li') ?? el, title: groupByElement.get(el)?.title })])
    .filter(([, kind]) => kind.type))
  const results = isSearchPage(doc, inputCandidates) ? collectResults({ doc, options, tag,
    rankTitle: widgets.find(widget => widget.kind === 'rank')?.title,
    exclude: new Set([...chosen.filter(item => item.dialog || category(item) !== 'body').map(item => item.el),
      ...widgets.filter(widget => widget.kind === 'rank').flatMap(widget => (widget.rank.items ?? [])
        .map(item => item.id && doc.querySelector(`[data-sm-id="${item.id}"]`)).filter(Boolean))]) }) : null
  const menus = menuData.menus.map(menu => ({ title: menu.title,
    items: menu.items.map(({ el, label, href }) => ({ id: tag(el, 'n'), label, href })) }))
  for (const el of oldTags) {
    if (!used.has(el)) el.removeAttribute('data-sm-id')
  }
  return {
    model,
    meta: {
      siteColor: pickSiteColor(doc),
      palette: pickSitePalette(doc),
      icons: Object.fromEntries([...chosen, ...chosenNav].filter(item => iconElements.has(item.el))
        .map(item => [item.el.getAttribute('data-sm-id'), iconElements.get(item.el)])),
      shortcuts: chosen.filter(item => shortcuts.has(item.el)).map(item => item.el.getAttribute('data-sm-id')),
      accounts: chosen.filter(item => !item.dialog && item.label && isAccountLabel(item.label))
        .map(item => item.el.getAttribute('data-sm-id')),
      selectedTabs: chosen.filter(item => item.el.getAttribute('aria-selected') === 'true')
        .map(item => item.el.getAttribute('data-sm-id')),
      labels: Object.fromEntries(chosen.filter(item => item.kind === 'link').map(item => {
        const fullLabel = maskText(stripSelectionState(readVisibleText(item.el, options)
          || item.el.getAttribute('aria-label') || item.el.getAttribute('title') || item.label))
        // 짧은 중복 링크는 화면이 meta.labels를 우선 사용해도 구역 이름을 유지한다.
        // 긴 기사 제목은 기존처럼 잘리지 않은 본문을 전달한다.
        const label = fullLabel.length <= 80 ? labelsByElement.get(item.el) || item.label : fullLabel
        return [item.el.getAttribute('data-sm-id'), label]
      })),
      info,
      widgets,
      types,
      results,
      menus,
      pageBlockIds: chosenBlocks.flatMap((item, index) => !item.dialog && !item.el.closest(navigationSelector)
        ? [model.blocks[index].id] : []),
      dialog: {
        blockIds: chosenBlocks.flatMap((item, index) => item.dialog ? [model.blocks[index].id] : []),
        actionIds: chosen.flatMap((item, index) => item.dialog && item !== searchCandidate
          ? [model.actions[index].id] : []),
      },
      sections,
      searchInputId: firstSearch?.el.getAttribute('data-sm-id') ?? null,
      summary: {
        blockIds: chosenBlocks.flatMap((item, index) => !item.dialog
          && main?.contains(item.el) && !item.el.closest(navigationSelector)
          && (item.block.type === 'heading'
            || (item.block.type === 'paragraph' && Array.from(item.block.text).length >= 30))
          ? [model.blocks[index].id] : []),
      },
      hidden: { ads: advertisements.size, controls: controls.size },
      host: doc.location.hostname,
    },
  }
}

export async function collectPageModel(options) {
  return (await collectPage(options)).model
}
