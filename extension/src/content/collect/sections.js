import { maskText } from './mask.js'
import { normalizeText, readVisibleText } from './label.js'
import { isSlideBox, isSlideName } from './carousel.js'
import { splitTopics } from './topic.js'
import { actionSelector } from './classify.js'
import { isNoise } from './noise.js'

const groupSelector = 'section, article, aside, ul, ol, [role="region"], [role="tablist"]'
const boxSelector = `${groupSelector}, div, main, form, fieldset`

// 배치로만 감춘 읽기용 제목은 인정하되 명시적 숨김·광고·닫힌 대화는 제외한다.
export function headingText(heading, options) {
  if (!heading) return ''
  const win = heading.ownerDocument.defaultView
  for (let el = heading; el; el = el.parentElement) {
    const style = win.getComputedStyle(el)
    if (el.hidden || el.getAttribute('aria-hidden') === 'true' || isNoise(el)
      || el.matches('dialog:not([open])') || style.display === 'none'
      || ['hidden', 'collapse'].includes(style.visibility) || style.opacity === '0') return ''
  }
  const text = options.isVisible(heading) ? readVisibleText(heading, options) : heading.textContent
  return maskText(normalizeText(text)).slice(0, 80)
}

function ownHeadings(box, options) {
  return Array.from(box.querySelectorAll('h2, h3, h4')).filter(heading => {
    const text = headingText(heading, options)
    if (!text || isSlideName(text)) return false
    // 자식 구역의 제목을 바깥 상자의 제목으로 가져오지 않는다.
    for (let parent = heading.parentElement; parent !== box; parent = parent.parentElement) {
      if (isSlideBox(parent, options)) return false
      if (parent.matches(groupSelector)
        || parent.hasAttribute('aria-label') || parent.hasAttribute('title')) return false
    }
    return true
  }).sort((a, b) => Number(options.isVisible(b)) - Number(options.isVisible(a)))
}

export function ownHeading(box, options, target) {
  return ownHeadings(box, options).find(heading => !target || heading.contains(target)
    || Boolean(heading.compareDocumentPosition(target) & 4))
}

// 제목이 하나뿐인 큰 목록은 정상 구역이다. 여러 구역을 감싼 큰 일반 틀만 경계로 삼는다.
export function wrapsManySections(box, options) {
  return box.querySelectorAll(actionSelector).length > 40
    && Array.from(box.querySelectorAll('h2, h3, h4')).filter(heading => headingText(heading, options)).length !== 1
}

export function groupActions(candidates, options) {
  const descriptions = new WeakMap()
  const describe = (box, el) => {
    if (!descriptions.has(box)) {
      const headings = box.tagName === 'BODY' ? [] : ownHeadings(box, options)
      const boundary = box.tagName === 'BODY' || (!box.matches(groupSelector) && wrapsManySections(box, options))
      const title = [box.getAttribute('aria-label'), box.getAttribute('title')]
        .map(normalizeText).find(name => name && !isSlideName(name)) ?? ''
      descriptions.set(box, { headings, title, boundary })
    }
    const { headings, title, boundary } = descriptions.get(box)
    const heading = headings.find(heading => heading.contains(el)
      || Boolean(heading.compareDocumentPosition(el) & 4))
    return { boundary, title: boundary ? '' : maskText(heading
      ? headingText(heading, options) : title).slice(0, 80) }
  }
  const ancestorTitle = (box, el) => {
    for (let parent = box.parentElement; parent; parent = parent.parentElement) {
      const description = describe(parent, el)
      if (description.boundary) break
      if (!isSlideBox(parent, options) && parent.matches(boxSelector) && description.title) return description.title
    }
    return ''
  }
  const groups = new Map()
  for (const candidate of candidates) {
    let box = candidate.el.parentElement
    let title = ''
    while (box.parentElement && box.tagName !== 'BODY') {
      const description = describe(box, candidate.el)
      if (description.boundary) break
      if (!isSlideBox(box, options) && box.matches(boxSelector)
        && (box.matches(groupSelector) || description.title)) {
        title = description.title || ancestorTitle(box, candidate.el)
        break
      }
      box = box.parentElement
    }
    // 같은 상자라도 제목 앞 링크와 제목 뒤 링크의 이름을 섞지 않는다.
    if (!groups.has(box)) groups.set(box, new Map())
    const titles = groups.get(box)
    if (!titles.has(title)) titles.set(title, { box, title, candidates: [] })
    titles.get(title).candidates.push(candidate)
  }
  const describeGroup = group => {
    const longLinks = group.candidates.filter(candidate => candidate.kind === 'link'
      && Array.from(candidate.label).length >= 20)
    const articles = longLinks.length > group.candidates.length / 2
    const singleArticle = group.box.tagName === 'ARTICLE' && group.title
      && group.candidates.length === 1 && group.candidates[0].kind === 'link'
    const tabs = group.box.matches('[role="tablist"]')
      || group.candidates.every(candidate => candidate.el.getAttribute('role') === 'tab')
    return {
      ...group,
      title: group.title || (tabs ? '분류' : articles ? '기사' : '바로 가기'),
      kind: articles ? 'articles' : singleArticle ? 'article' : 'buttons',
    }
  }
  const merged = []
  const split = Array.from(groups.values()).flatMap(titles => Array.from(titles.values(), describeGroup))
    .flatMap(group => splitTopics(group, (el, boundary) => {
      for (let box = el.parentElement; box && box !== boundary; box = box.parentElement) {
        const description = describe(box, el)
        if (description.boundary) break
        if (!isSlideBox(box, options) && description.title) return description.title
      }
      return ''
    }))
  for (const group of split) {
    if (options.roleForGroup) group.role = options.roleForGroup(group)
    const previous = merged.at(-1)
    // 기사 한 개짜리 구역은 역할 판정의 최소 개수에 못 미쳐도 이웃 기사 묶음과 합친다.
    const sameRole = previous?.role === group.role || (previous?.kind === 'articles' && group.kind === 'articles'
      && [previous.role, group.role].every(role => ['other', 'headline'].includes(role)))
    if (previous?.title === group.title && sameRole) {
      previous.candidates.push(...group.candidates)
      if (previous.topic !== group.topic) previous.topic = ''
      previous.topicSplit ||= group.topicSplit
      // 합친 뒤의 링크 비율과 개수로 카드 종류를 다시 판단한다.
      Object.assign(previous, describeGroup(previous))
      if (options.roleForGroup) previous.role = options.roleForGroup(previous)
    } else {
      merged.push(group)
    }
  }
  return merged
}
