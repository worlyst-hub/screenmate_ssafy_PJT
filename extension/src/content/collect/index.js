import { validatePageModel } from '../../shared/schema.js'
import { findMainRoot } from './root.js'
import { isVisible as defaultIsVisible } from './visible.js'
import { isNoise } from './noise.js'
import { getLabel, normalizeText, readVisibleText } from './label.js'
import { actionSelector, classify } from './classify.js'
import { tagElement } from './tag.js'
import { maskText } from './mask.js'

const cleanText = text => maskText(normalizeText(text)).slice(0, 1000)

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
    const texts = items.slice(0, 20).map(read).filter(Boolean)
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
    const heading = Array.from(parent.children).find(child =>
      child.matches('h1, h2, h3, h4, h5, h6, [role="heading"]') && options.isVisible(child))
    const label = normalizeText(parent.getAttribute('aria-label'))
      || normalizeText(parent.getAttribute('title'))
      || (heading ? readVisibleText(heading, options) : '')
    if (label) return maskText(label).slice(0, 80)
  }
  return ''
}

function distinguishLabels(candidates, options) {
  const count = labels => {
    const counts = new Map()
    for (const label of labels) counts.set(label, (counts.get(label) ?? 0) + 1)
    return counts
  }
  const withContext = (label, context) => context
    ? `${label.slice(0, 40)} (${context.slice(0, 37)})` : label
  const originalCounts = count(candidates.map(candidate => candidate.label))
  const labels = candidates.map(candidate => originalCounts.get(candidate.label) > 1
    ? withContext(candidate.label, candidate.heading) : candidate.label)
  const headingCounts = count(labels)
  for (let index = 0; index < candidates.length; index += 1) {
    if (headingCounts.get(labels[index]) < 2) continue
    const candidate = candidates[index]
    const region = regionLabel(candidate.el, options)
    if (region) labels[index] = withContext(candidate.label, region)
  }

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

export async function collectPageModel({
  doc = document,
  isVisible = defaultIsVisible,
  now = () => new Date(),
} = {}) {
  if (!doc.body) throw new Error('읽을 본문이 없습니다')

  // 한 번 수집하는 동안만 계산 결과를 재사용한다.
  const visibility = new WeakMap()
  const duplicateSlides = new Set()
  const visible = el => {
    if (!visibility.has(el)) {
      const parentVisible = !el.parentElement || visible(el.parentElement)
      visibility.set(el, parentVisible && !duplicateSlides.has(el) && !isNoise(el) && isVisible(el))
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
  const dialogElements = new WeakSet()
  const seenLinks = new Map()
  const blockCounts = { dialog: 0, main: 0 }
  let precedingHeading = ''
  let firstHeading = ''

  if (visible(doc.body) && !isNoise(doc.body)) {
    for (let el = walker.nextNode(); el; el = walker.nextNode()) {
      const dialog = dialogElements.has(el.parentElement) || isDialog(el)
      if (dialog) dialogElements.add(el)
      const type = classify(el)
      if (type === 'heading') {
        precedingHeading = cleanText(readVisibleText(el, options)).slice(0, 80)
        if (!dialog && !firstHeading && el.tagName === 'H1') firstHeading = precedingHeading
      }
      if (type === 'action') {
        if (el.matches(':disabled') || el.hasAttribute('disabled')
          || el.closest('[aria-disabled="true"]')) continue
        const label = maskText(getLabel(el, options))
        const kind = el.tagName === 'A' || el.getAttribute('role') === 'link' ? 'link' : 'button'
        if (kind === 'link' && el.hasAttribute('href')) {
          const href = el.href ?? el.getAttribute('href')
          if (!seenLinks.has(label)) seenLinks.set(label, new Set())
          if (seenLinks.get(label).has(href)) continue
          seenLinks.get(label).add(href)
        }
        const candidate = { el, label, kind, heading: precedingHeading, dialog }
        if (!dialog && kind === 'link' && el.closest('nav, header, [role="navigation"]')) {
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

      const blockGroup = dialog ? 'dialog' : 'main'
      if ((!dialog && !main?.contains(el)) || blockCounts[blockGroup] >= 200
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
        blocks.push({ el, block, dialog })
        blockCounts[blockGroup] += 1
      }
    }
  }

  // 이름 없는 검색 버튼도 연결한 뒤, 대화상자와 검색 버튼을 우선 확보한다.
  const submitButtons = new Map()
  for (const input of inputCandidates.filter(input => input.kind === 'search')) {
    const submit = findSearchButton(input.el, actionCandidates)
    if (submit) {
      if (!submit.label) submit.label = '검색'
      submitButtons.set(input.el, submit.el)
    }
  }
  const required = new Set(submitButtons.values())
  const priority = candidate => {
    if (candidate.dialog) return 0
    if (required.has(candidate.el)) return 1
    return main?.contains(candidate.el) ? 2 : 3
  }
  const prioritized = actionCandidates.filter(candidate => candidate.label)
    .sort((a, b) => priority(a) - priority(b))
  const selected = new Set(prioritized.slice(0, 50).map(candidate => candidate.el))
  const chosen = actionCandidates.filter(candidate => selected.has(candidate.el))
    .sort((a, b) => Number(b.dialog) - Number(a.dialog))
  const actionLabels = distinguishLabels(chosen, options)
  const chosenNav = navCandidates.filter(candidate => candidate.label).slice(0, 30)
  const navLabels = distinguishLabels(chosenNav, options)
  const chosenBlocks = blocks.sort((a, b) => Number(b.dialog) - Number(a.dialog)).slice(0, 200)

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
  for (const el of oldTags) {
    if (!used.has(el)) el.removeAttribute('data-sm-id')
  }

  const content = [model.title, ...model.blocks.map(blockText)].join('\n')
  const digest = await globalThis.crypto.subtle.digest('SHA-256', new TextEncoder().encode(content))
  model.content_hash = Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('')
  if (!validatePageModel(model).ok) throw new Error('페이지 수집 결과 형식이 올바르지 않습니다')
  return model
}
