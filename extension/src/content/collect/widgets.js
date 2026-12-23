import { getLabel, readVisibleText } from './label.js'
import { maskText } from './mask.js'
import { isSlideBox } from './carousel.js'
import { sectionRole, temperaturePattern } from './roles.js'
import { headingText as sectionHeadingText } from './sections.js'
import { itemType, majorityType, withoutDuration } from './kinds.js'

const prevName = /^(?:이전|prev(?:ious)?|◀)(?:\s*(?:페이지|목록|슬라이드|page|slide|보기))*$/i
const nextName = /^(?:다음|next|▶)(?:\s*(?:페이지|목록|슬라이드|page|slide|보기))*$/i

const headingAccessory = /^(?:i|\?|(?:i\s*)?(?:안내|도움말|정보)(?:\s*(?:보기|열기))?|닫기|신청하기|(?:.{0,12}\s)?(?:더\s*보기|전체\s*보기|바로\s*가기))?$/

// 순위 구분이 분명한 접두어만 뗀다. 연도·소수·'1위에' 같은 기사 제목은 보존한다.
const stripRank = title => title.replace(/^\d+\s*(?:위(?=[\s,.:)]|$)\s*[,.:)]?\s*|[.)](?!\d)\s*)/, '').trim()
// '위,'가 화면에 안 보이는 글자라 숫자만 읽히는 순위 표시는, 순위 전용 요소가 있을 때만 숫자를 뗀다.
const listTitle = (title, link) => {
  const badge = [...link.querySelectorAll('*')].map(el => el.textContent.trim().match(/^(\d{1,3})\s*위\s*,?$/)).find(Boolean)
  const stripped = stripRank(title)
  return badge && stripped === title ? title.replace(new RegExp(`^${badge[1]}(?=\\s)\\s*`), '') : stripped
}

// 기존 화면에서 숨긴 넘기기 조작은 위젯 안에서만 다시 사용한다.
export function collectWidgets({ doc, groups, sections, info, options, tag, sensitiveElements = [] }) {
  const read = el => maskText(readVisibleText(el, options))
  const safe = el => options.isVisible(el)
    && !el.closest('dialog, [role="dialog"], [aria-modal="true"]')
    && !sensitiveElements.some(input => el.contains(input))
  const controls = box => [...box.querySelectorAll('button, [role="button"]')]
    .filter(el => safe(el) && !el.matches(':disabled, [disabled], [aria-disabled="true"]'))
  const pagerFor = box => {
    const buttons = controls(box)
    const named = (el, pattern) => [getLabel(el, options), el.getAttribute('aria-label')].some(name => pattern.test(name || ''))
    const previous = buttons.find(el => named(el, prevName))
    const next = buttons.find(el => named(el, nextName))
    if (!previous && !next) return null
    const count = read(box).match(/\b(\d+)\s*\/\s*(\d+)\b/)
    const valid = previous && next && count && +count[1] > 0 && +count[1] <= +count[2]
    return { prevId: previous ? tag(previous, 'a') : null, nextId: next ? tag(next, 'a') : null,
      current: valid ? +count[1] : null, total: valid ? +count[2] : null }
  }
  const widgets = []
  const seen = new Set()
  // 화면에는 숨겨 두고 읽기 프로그램용으로만 둔 제목(screen_out 등)도 구역 이름으로 쓴다
  const headingText = el => sectionHeadingText(el, options)
  // 옆 상자(스코어보드처럼 사진·링크가 있는 다른 구역)의 제목은 이 목록의 제목으로 보지 않는다
  const ownHeading = (box, el) => {
    if (el.closest('a[href], [role="link"]')) return false
    let branch = el
    while (branch.parentElement && branch.parentElement !== box) branch = branch.parentElement
    if (branch === el) return true
    if (branch.matches('section, article, aside, [role="region"]') || branch.querySelector('img, [role="tablist"]')) return false
    // 제목 줄에 붙은 "더보기"·안내 단추는 옆 구역의 내용이 아니다.
    return [...branch.querySelectorAll('a[href], [role="link"], button')].every(item =>
      headingAccessory.test(getLabel(item, options) || ''))
  }
  const headingOf = (box, inner) => [...box.querySelectorAll('h1, h2, h3, h4, [role="heading"]')]
    .sort((a, b) => Number(options.isVisible(b)) - Number(options.isVisible(a)))
    .find(el => !el.closest('dialog, [role="dialog"], [aria-modal="true"]') && !inner.contains(el) && ownHeading(box, el) && headingText(el))
  // 목록을 감싼 상자 중 제목이 있는 가장 가까운 상자를 위젯 범위로 본다 (큰 section 하나에 여러 구역이 든 사이트 대비)
  // 다른 구역의 제목·탭 줄까지 품은 큰 상자로 올라가면 멈추고 바로 아래 상자를 쓴다
  const tooBig = box => box.querySelectorAll('[role="tablist"]').length > 1
    || [...box.querySelectorAll('h1, h2, h3, h4, [role="heading"]')].filter(headingText).length > 2
  const widgetBox = parent => {
    let box = parent
    let previous = parent
    for (let depth = 0; box && depth < 8; depth += 1, previous = box, box = box.parentElement) {
      if (box.matches('body, main') || tooBig(box)) return previous
      if (headingOf(box, parent) || box.querySelector('[role="tablist"]')) return box
      if (box.matches('section, article, aside, [role="region"]')) return box
    }
    return previous
  }
  // 제목 링크(8자 이상)가 모두 같은 모양의 형제 칸에 나뉘어 있고 주소가 다르면 기사 묶음이다.
  // 한 기사 안의 사진·제목 링크(같은 주소)나 언론사·댓글 링크(짧은 이름)는 묶음으로 보지 않는다.
  const isBundle = (child, links) => {
    const titles = links.filter(link => read(link).length >= 8)
    if (new Set(titles.map(link => link.href || link)).size < 2) return false
    let box = titles[0].parentElement
    while (box !== child && !titles.every(link => box.contains(link))) box = box.parentElement
    const cells = [...box.children].filter(cell => titles.some(link => cell !== link && cell.contains(link)))
    return cells.length >= 2 && titles.every(link => cells.some(cell => cell.contains(link)))
      && new Set(cells.map(cell => cell.tagName)).size === 1
  }
  const byBox = new Map()
  const itemLinks = new Map()
  for (let index = 0; index < groups.length; index += 1) {
    const group = groups[index]
    const section = sections[index]
    if (!safe(group.box)) continue
    // 구역 상자 하나만 보면 옆의 글자 목록을 놓치므로 위젯 범위 상자 전체를 살핀다
    const root = widgetBox(group.box)
    if (root.matches('body, main')) continue
    for (const parent of [root, ...root.querySelectorAll('ul, ol, div')]) {
      const shapes = new Map()
      for (const child of parent.children) {
        if (!safe(child) || child.matches('a, button, [role="tab"]')) continue
        // 수집 개수 제한에 밀려 꼬리표가 없는 링크도 위젯 항목으로는 쓴다 (누를 때 쓰도록 꼬리표를 붙인다)
        const links = [...child.querySelectorAll('a[href], [role="link"]')]
          .filter(el => safe(el) && !el.matches(':disabled, [disabled], [aria-disabled="true"]')
            && !el.closest('[aria-disabled="true"]') && getLabel(el, options))
        if (!links.length) continue
        // 기사 여러 개를 담은 묶음은 건너뛰고 안쪽 카드를 따로 읽는다.
        if (isBundle(child, links)) continue
        const shape = `${child.tagName}.${[...child.classList].sort().join('.')}|${[...child.children].map(el => el.tagName).join(',')}`
        if (!shapes.has(shape)) shapes.set(shape, [])
        shapes.get(shape).push({ child, links })
      }
      for (const entries of shapes.values()) {
        // 사진 카드는 2개만 있는 경우가 많아 같은 상자의 글자 목록과 합칠 수 있게 2개부터 받는다
        const photoCards = entries.length === 2 && entries.every(({ child }) => child.querySelector('img'))
        if (entries.length < 3 && !photoCards) continue
        const items = entries.map(({ child, links }) => {
          const link = links.sort((a, b) => read(b).length - read(a).length)[0]
          const source = [...child.querySelectorAll('*')].filter(el => safe(el)
            && !el.closest('a, [role="link"]') && !el.children.length)
            .map(read).find(text => text.length >= 2 && text.length <= 12 && /[가-힣a-z]/i.test(text)
              && !/^\d+\s*(?:초|분|시간|일|개월|년)\s*전$/.test(text)) || ''
          const photo = [...child.querySelectorAll('img')].find(el => {
            if (!safe(el)) return false
            const rect = el.getBoundingClientRect()
            return rect.width >= 60 && rect.height > 1 && el.getAttribute('width') !== '1'
              && el.getAttribute('height') !== '1' && /^https?:\/\//i.test(el.currentSrc || el.src)
          })
          // 지난 수집에서 위젯 전용으로 붙인 ID도 이번 수집의 사용 목록에 남긴다.
          tag(link, 'a')
          itemLinks.set(link.getAttribute('data-sm-id'), link)
          const kind = itemType(link, { box: child })
          return { id: link.getAttribute('data-sm-id'), title: withoutDuration(listTitle(read(link) || maskText(getLabel(link, options)), link)),
            type: kind.type, duration: kind.duration, source, image: photo ? photo.currentSrc || photo.src : null }
        }).filter(item => !seen.has(item.id))
        if (items.length < (photoCards ? 2 : 3)) continue
        items.forEach(item => seen.add(item.id))
        const box = widgetBox(parent)
        const itemSection = sections.find(part => part.actionIds.includes(items[0].id)) ?? section
        if (!byBox.has(box)) byBox.set(box, { box, parent, section: itemSection, items: [],
          top: parent.getBoundingClientRect().top + (doc.defaultView?.scrollY ?? 0) })
        byBox.get(box).items.push(...items)
      }
    }
  }
  // 같은 상자 안의 사진 목록과 글자 목록은 한 위젯으로 합친다. 사진·출처가 있는 항목이 3개 이상이어야 기사·글 목록으로 본다.
  for (const { box, parent, section, items, top } of byBox.values()) {
    if (items.length < 3 || items.filter(item => item.image || item.source).length < 2) continue
    // 사진 없이 몇 칸에만 붙은 글자는 출처가 아니라 묶음 이름이다 (서비스 목록을 기사 목록으로 보지 않는다)
    if (!items.some(item => item.image) && items.filter(item => item.source).length * 3 < items.length) continue
    // 바깥 상자에서 먼저 찾은 항목이 앞에 오지 않도록 페이지에 놓인 순서로 맞춘다 (순위 1·2·3 유지)
    items.sort((a, b) => itemLinks.get(a.id).compareDocumentPosition(itemLinks.get(b.id)) & 4 ? -1 : 1)
    // 제목이 모두 같은 목록(LIVE·LIVE·LIVE 같은 표시)은 기사·글 목록이 아니다
    if (new Set(items.map(item => item.title)).size < 3) continue
    const boxIds = new Set([...box.querySelectorAll('[data-sm-id]')].map(el => el.getAttribute('data-sm-id')))
    const tabIds = [...new Set(sections.flatMap(part => (part.tabIds ?? []).filter(id => boxIds.has(id))))]
    const heading = headingOf(box, parent)
    const candidates = items.map(item => ({ el: itemLinks.get(item.id), label: item.title, kind: 'link' }))
    const type = majorityType(items)
    const fallback = type === 'product' ? '쇼핑' : type === 'article' ? '기사' : candidates.some(item => /재생시간|\b\d{1,2}:\d{2}\b/.test(read(item.el))) ? '동영상'
      : candidates.every(item => item.label.length >= 15) ? '기사' : ''
    widgets.push({ key: items[0].id, kind: 'list', role: type === 'product' ? 'product' : sectionRole({ box, candidates }, options),
      title: (heading && headingText(heading)) || fallback,
      topic: section.topic || null, tabIds, items, pager: pagerFor(box),
      top })
  }
  // 실시간 순위: 제목에 실시간·트렌드·순위가 붙은 상자를 먼저 찾고, 한 줄씩 돌아가며 숨은 줄까지 1~10위를 모두 읽는다.
  const ranked = titledRank(doc, { safe, tag, options })
  if (ranked) {
    const sectionKey = sections.find(section => section.actionIds.some(id => ranked.ids.has(id)))?.actionIds[0] ?? null
    const first = ranked.items[0]
    widgets.push({ key: first.id || `rank-${widgets.length}`, sectionKey, kind: 'rank', role: 'info', title: ranked.title,
      topic: null, tabIds: [], rank: { no: first.no, text: first.text, nextId: null, items: ranked.items } })
  }
  // 제목 붙은 순위 상자가 없을 때만: 슬라이드/순위 목록은 현재 보이는 한 줄만 남긴다.
  for (const box of ranked ? [] : doc.querySelectorAll('section, aside, [role="region"]')) {
    if (!safe(box)) continue
    const lines = [...box.querySelectorAll('li, [aria-roledescription="slide"], .swiper-slide, [role="group"]')]
      .filter(el => safe(el) && (el.matches('li') || isSlideBox(el, options)))
      .map(el => ({ el, match: /^\d+\s*\//.test(read(el)) || /°|℃|˚\s*C/i.test(read(el)) ? null
        : read(el).match(/^(\d{1,2})\s*(?:위\s*)?\s+(.{2,60})$/) }))
      .filter(item => item.match && +item.match[1] >= 1 && +item.match[1] <= 20)
    if (!lines.length || (lines.length === 1 && !isSlideBox(lines[0].el, options))) continue
    const { el, match } = lines[0]
    const link = el.querySelector('[data-sm-id]')
    const key = link?.getAttribute('data-sm-id') || `rank-${widgets.length}`
    const sectionKey = sections.find(section => section.actionIds.includes(key))?.actionIds[0] ?? null
    widgets.push({ key, sectionKey, kind: 'rank', role: 'info', title: '실시간', topic: null, tabIds: [],
      rank: { no: +match[1], text: match[2], nextId: pagerFor(box)?.nextId || null } })
  }
  for (const [index, item] of info.entries()) {
    const text = item.lines.join(' ')
    const base = { key: `info-${index}`, sectionKey: item.section, role: 'info', title: item.title, topic: null, tabIds: [], text }
    const temp = text.match(temperaturePattern)
    if (temp) {
      const state = text.match(/(?:^|\s)(맑음|흐림|구름\s*많음|구름|비|눈)(?=\s|$)/)?.[1] || ''
      let high = text.match(new RegExp(`최고\\s*(${temperaturePattern.source})`, 'i'))?.[1] || ''
      let low = text.match(new RegExp(`최저\\s*(${temperaturePattern.source})`, 'i'))?.[1] || ''
      // "현재 4.8° 4° / -4°"처럼 현재 기온 뒤에 최고/최저가 오면 현재 기온은 쓰지 않는다.
      // 빗금(/) 짝을 먼저 찾고, 없으면 온도가 세 개 이상일 때 현재 기온 다음 두 값을, 두 개뿐이면 그 둘을 쓴다.
      const temps = [...text.matchAll(new RegExp(temperaturePattern.source, 'gi'))].map(match => match[0])
      const pair = text.match(new RegExp(`(${temperaturePattern.source})\\s*/\\s*(${temperaturePattern.source})`, 'i'))
        ?? (temps.length >= 3 ? [null, temps[1], temps[2]] : temps.length === 2 ? [null, temps[0], temps[1]] : null)
      if (pair) {
        const values = pair.slice(1).sort((a, b) => parseFloat(a) - parseFloat(b))
        low ||= values[0]
        high ||= values[1]
      }
      const extra = [...text.matchAll(/(?:초)?미세먼지\s*(?:매우\s*나쁨|나쁨|보통|좋음)/g)].map(match => match[0]).join(' · ')
      // 위치를 추측해 지우지 않고 허용한 기상 정보만 남긴다.
      widgets.push({ ...base, kind: 'weather', title: '날씨', topic: 'weather',
        text: [temp[0], state, high && `최고 ${high}`, low && `최저 ${low}`, extra].filter(Boolean).join(' · '),
        weather: { temp: temp[0], state, high, low, extra } })
      continue
    }
    const stock = [...text.replace(item.title, '').matchAll(/([가-힣A-Za-z][가-힣A-Za-z\d ]*?)\s+([\d,]+(?:\.\d+)?)\s*([▲▼+−-]|상승|하락)?\s*(\d+(?:\.\d+)?%)/g)]
      .map(match => ({ name: match[1].trim(), value: match[2], change: match[4],
        dir: /▲|\+|상승/.test(match[3] || '') ? 'up' : /▼|−|-|하락/.test(match[3] || '') ? 'down' : null }))
    widgets.push(stock.length >= 2 ? { ...base, kind: 'stock', topic: 'finance', stock }
      : { ...base, kind: 'info' })
  }
  return widgets
}

// 날씨·증시 값이 링크 이름 자체에 들어 있는 경우(예: "5.2° 맑음 최저기온 -3° 최고기온 6°",
// "코스피 5,290.34 상승 139.86 +2.72%", "삼성전자 상승 4.15% 185,500")에 위젯을 만든다.
// links: [{ id, label }] 문서 순서. 시간대 그래프 줄("17시 구름많음 4° 19 흐림 0° …")은 쓰지 않는다.
export function linkWidgets(links) {
  const widgets = []
  // '비디오'·'눈길' 같은 제목 속 글자는 날씨 상태로 보지 않는다.
  const weatherState = /(?:^|[^\p{L}\p{N}])(맑음|흐림|구름\s*많음|구름|비|눈)(?=$|[^\p{L}\p{N}])/u
  const weatherRange = new RegExp(`최[고저]\\s*(?:기온)?\\s*${temperaturePattern.source}`, 'i')
  const weatherLinks = links.filter(link => temperaturePattern.test(link.label)
    && (weatherState.test(link.label) || weatherRange.test(link.label))
    && !/\d{1,2}\s*시\b/.test(link.label)
    && [...link.label.matchAll(new RegExp(temperaturePattern.source, 'gi'))].length <= 3)
  const first = weatherLinks[0]
  if (first) {
    const text = first.label
    const temp = text.match(temperaturePattern)[0]
    const state = text.match(weatherState)?.[1] || ''
    const high = text.match(new RegExp(`최고(?:기온)?\\s*(${temperaturePattern.source})`, 'i'))?.[1] || ''
    const low = text.match(new RegExp(`최저(?:기온)?\\s*(${temperaturePattern.source})`, 'i'))?.[1] || ''
    widgets.push({ key: first.id, sectionKey: first.id, kind: 'weather', role: 'info', title: '날씨',
      topic: 'weather', tabIds: [],
      text: [temp, state, high && `최고 ${high}`, low && `최저 ${low}`].filter(Boolean).join(' · '),
      weather: { temp, state, high, low, extra: '' } })
  }
  const stock = links.flatMap(link => {
    const label = link.label
    const change = label.match(/[+-]?\d+(?:\.\d+)?\s*%/)?.[0]
    if (!change || !/상승|하락|보합|▲|▼|[+-]\d/.test(label)) return []
    const name = label.match(/^([가-힣A-Za-z][가-힣A-Za-z\d&. ]*?)\s+(?=[\d+-]|상승|하락|보합|▲|▼)/)?.[1]
    const numbers = [...label.replace(change, ' ').matchAll(/\d[\d,]*(?:\.\d+)?/g)].map(match => match[0])
    if (!name || !numbers.length) return []
    // 지수(5,290.34)와 등락 폭(139.86)이 함께 있으면 큰 값이 현재 값이다.
    const value = numbers.sort((a, b) => parseFloat(b.replace(/,/g, '')) - parseFloat(a.replace(/,/g, '')))[0]
    const dir = /상승|▲|\+/.test(label) ? 'up' : /하락|▼|-\d/.test(label) ? 'down' : null
    return [{ id: link.id, name: name.trim(), value, change: change.replace(/^[+-]/, '').replace(/\s/g, ''), dir }]
  })
  if (stock.length >= 2) {
    widgets.push({ key: stock[0].id, sectionKey: stock[0].id, kind: 'stock', role: 'info', title: '증시',
      topic: 'finance', tabIds: [], text: '', stock: stock.map(({ id, ...item }) => item) })
  }
  return widgets
}

const rankTitle = /실시간|트렌드|순위|인기\s*검색|급상승/
const rankLine = /^(\d{1,2})\s*위?\s+(.{2,80})$/
// 줄 끝의 변동 표시(신규·상승·하락·동일, ▲3)와 "댓글 241"은 제목에서 뗀다.
const rankTail = /\s*(?:순위\s*(?:신규\s*진입|신규|상승|하락|동일|유지|변동\s*없음)|댓글\s*[\d,]+|신규|new|상승|하락|동일|유지|[▲▼↑↓]\s*\d*|-)\s*$/i
const trendOf = text => /신규|new/i.test(text) ? 'new' : /상승|▲|↑/.test(text) ? 'up' : /하락|▼|↓/.test(text) ? 'down' : ''

// 숨은 줄은 읽기 프로그램용 글자(textContent)로 읽는다. 링크 주소·입력값은 읽지 않는다.
function titledRank(doc, { safe, tag }) {
  const plain = el => maskText(el.textContent.replace(/\s+/g, ' ').trim())
  const headings = [...doc.querySelectorAll('h2, h3, h4, strong, em, span, [aria-label]')]
    .filter(el => {
      const name = el.matches('[aria-label]') ? el.getAttribute('aria-label') : plain(el)
      return name && name.length <= 15 && rankTitle.test(name) && !el.closest('a, button, #screenmate-root')
    })
  for (const heading of headings) {
    let box = heading.parentElement
    for (let depth = 0; box && depth < 6 && !box.matches('body'); depth += 1, box = box.parentElement) {
      const lines = [...box.querySelectorAll('li, a')].filter(el => !el.querySelector('li'))
      const items = new Map()
      for (const el of lines) {
        const match = plain(el).match(rankLine)
        if (!match || +match[1] < 1 || +match[1] > 10 || items.has(+match[1])) continue
        let text = match[2]
        for (let i = 0; i < 3; i += 1) text = text.replace(rankTail, '')
        if (text.length < 2) continue
        const link = el.matches('a') ? el : el.querySelector('a')
        const id = link && safe(link) ? (link.getAttribute('data-sm-id') || null) : null
        // 주소는 화면용 meta에만 두고(서버로 보내지 않음) 숨은 줄을 누를 때 다시 찾는 데 쓴다.
        const href = link?.href && /^https?:/.test(link.href) ? link.href : ''
        items.set(+match[1], { no: +match[1], text, trend: trendOf(match[2]), id, href })
      }
      if (items.size < 3) continue
      if (!safe(box)) break
      const sorted = [...items.values()].sort((a, b) => a.no - b.no)
      // "실시간 실시간 트렌드"처럼 숨은 글자와 보이는 글자가 겹친 제목은 앞의 반복을 뗀다.
      const name = (heading.matches('[aria-label]') ? heading.getAttribute('aria-label') : plain(heading)).replace(/^(.+?)\s+(?=\1)/, '')
      return { title: name, items: sorted, ids: new Set(sorted.map(item => item.id).filter(Boolean)) }
    }
  }
  return null
}
