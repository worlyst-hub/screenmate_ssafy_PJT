import { typeNames, withoutDuration } from '../collect/kinds.js'

function shorten(text, limit) {
  return Array.from(text).slice(0, limit).join('')
}

function buildBlock(block) {
  const base = { id: block.id, type: block.type }
  if (block.type === 'paragraph') {
    const text = shorten(block.text, 120)
    return { ...base, text, fullText: block.text, truncated: text !== block.text }
  }
  if (block.type === 'heading') return { ...base, text: block.text, level: block.level }
  if (block.type === 'list') {
    return {
      ...base,
      items: block.items.slice(0, 5),
      allItems: [...block.items],
      hiddenCount: Math.max(0, block.items.length - 5),
    }
  }
  if (block.type === 'table') {
    return { ...base, rows: block.rows.slice(0, 5).map(row => [...row]) }
  }
  return { ...base, text: `[그림] ${block.alt}` }
}

function buildAction(action) {
  return { id: action.id, no: action.no, label: action.label, kind: action.kind }
}

// 수집기의 번호 배정과 화면의 접기 기준이 같도록 함께 사용한다.
export function sectionActionLimit(section) {
  return section.kind === 'articles' ? 5 : 9
}

export function groupSections(sections) {
  const grouped = []
  const isArticle = section => (section.kind === 'article' || !section.kind)
    && section.title && section.actions.length === 1
  for (let index = 0; index < sections.length;) {
    const section = sections[index]
    const longLinks = section.actions.filter(action => action.kind === 'link'
      && Array.from(action.label).length >= 20).length
    if (section.kind === 'articles' || (!section.kind && longLinks > section.actions.length / 2)) {
      grouped.push({ ...section, kind: 'articles' })
      index += 1
      continue
    }
    if (!isArticle(section)) {
      grouped.push({ ...section, kind: 'buttons' })
      index += 1
      continue
    }

    let end = index + 1
    while (end < sections.length && isArticle(sections[end])) end += 1
    if (end - index > 1) {
      grouped.push({
        title: '읽을거리',
        kind: 'articles',
        actions: sections.slice(index, end).map(item => ({
          ...item.actions[0],
          label: item.title,
        })),
      })
    } else {
      grouped.push({ ...section, kind: 'buttons' })
    }
    index = end
  }
  return grouped
}

function buildBaseView(model, meta, { expanded = {} } = {}) {
  const dialogBlockIds = new Set(meta.dialog.blockIds)
  const dialogActionIds = new Set(meta.dialog.actionIds)
  const pageBlockIds = meta.pageBlockIds && new Set(meta.pageBlockIds)
  const bodyBlocks = model.blocks.filter(block => !dialogBlockIds.has(block.id)
    && (!pageBlockIds || pageBlockIds.has(block.id)))
  const dialogBlocks = model.blocks.filter(block => dialogBlockIds.has(block.id)).map(buildBlock)
  const dialogHeading = dialogBlocks.find(block => block.type === 'heading')
  const dialogActions = model.actions.filter(action => dialogActionIds.has(action.id)).map(buildAction)
  const actionsById = new Map(model.actions.map(action => [action.id, action]))
  const summaryIds = new Set(meta.summary?.blockIds ?? bodyBlocks.map(block => block.id))
  const summaryBlocks = bodyBlocks.filter(block => summaryIds.has(block.id))
  const firstParagraph = summaryBlocks.find(block => block.type === 'paragraph'
    && Array.from(block.text).length >= 30)
  const firstHeading = summaryBlocks.find(block => block.type === 'heading')
  const title = model.title.trim()
  const genericTitle = Array.from(title).length <= 4 || /^(메인|홈|home|index)$/i.test(title)
  const sentences = firstParagraph?.text.match(/[^.!?。！？]+(?:[.!?。！？]+|$)/gu) ?? []
  const searchInput = model.inputs.find(input => input.kind === 'search' && !input.sensitive
    && (meta.searchInputId === undefined || input.id === meta.searchInputId))
  const searchAction = searchInput && !dialogActionIds.has(searchInput.submit_id)
    ? actionsById.get(searchInput.submit_id) : null
  const search = searchInput ? {
    id: searchInput.id,
    label: searchInput.label || '검색어',
    submitNo: searchAction?.no ?? null,
  } : null
  // 검색 버튼은 검색줄에서 한 번만 보여 주며 구역별 표시 개수와 따로 센다.
  const bodySections = meta.sections.map(section => ({
    title: section.title,
    kind: section.kind,
    actions: section.actionIds
      .filter(id => !dialogActionIds.has(id) && id !== searchAction?.id && actionsById.has(id))
      .map(id => buildAction(actionsById.get(id))),
  })).filter(section => section.actions.length)
  const sections = groupSections(bodySections).map((section, index) => {
    const limit = sectionActionLimit(section)
    const actions = section.actions.map((action, actionIndex) => ({
      ...action,
      visible: actionIndex < limit || expanded[index] === true,
    }))
    return {
      ...section,
      title: section.title || (section.kind === 'articles' ? '기사' : '바로 가기'),
      actions,
      hiddenCount: actions.filter(action => !action.visible).length,
    }
  })
  const hiddenActionCount = sections.reduce((count, section) => count + section.hiddenCount, 0)

  return {
    header: {
      siteName: genericTitle && meta.host ? [meta.host, title].filter(Boolean).join(' · ') : title,
    },
    dialog: dialogBlocks.length || dialogActions.length
      ? {
        title: dialogHeading ? `알림 · ${dialogHeading.text}` : '알림',
        blocks: dialogBlocks.filter(block => block !== dialogHeading),
        actions: dialogActions,
      } : null,
    summary: firstParagraph ? {
      source: 'page',
      title: firstHeading?.text ?? '',
      text: shorten(sentences.slice(0, 3).join('').trim() || firstParagraph.text, 150),
    } : null,
    search,
    sections,
    hiddenActionCount,
    blocks: bodyBlocks.map(buildBlock),
    // 허용한 설명 필드만 복사한다. 입력값이 잘못 섞여 와도 읽거나 전달하지 않는다.
    inputs: model.inputs.map(input => ({
      id: input.id,
      label: input.label,
      kind: input.kind,
      locked: input.sensitive === true,
      note: input.sensitive ? '이 칸은 원래 화면에서 직접 입력해 주세요' : '입력은 원래 화면에서 해 주세요',
      ...(input.kind === 'search' && !input.sensitive
        ? { submitNo: actionsById.get(input.submit_id)?.no ?? null } : {}),
    })),
    nav: {
      title: '사이트 메뉴',
      expanded: false,
      actions: model.nav.map((item, index) => ({
        id: item.id,
        no: model.actions.length + index + 1,
        label: item.label,
        kind: 'link',
      })),
    },
    // 0개인 항목은 빼고 알린다 (예: "광고 3개는 접어 뒀어요")
    hiddenNote: [
      meta.hidden.ads > 0 ? `광고 ${meta.hidden.ads}개` : '',
      meta.hidden.controls > 0 ? `화면 도구 ${meta.hidden.controls}개` : '',
      hiddenActionCount > 0 ? `버튼 ${hiddenActionCount}개` : '',
    ].filter(Boolean).join(', ').replace(/(.+)/, '$1는 접어 뒀어요'),
  }
}


// 검색줄이 있으면 같은 제출 버튼과 포털의 일반 검색 바로가기는 카드로 다시 만들지 않는다.
export function duplicateSearchIds(model, meta, search) {
  if (!search) return new Set()
  const ids = new Set(model.inputs.filter(input => input.id === search.id).map(input => input.submit_id).filter(Boolean))
  for (const action of [...(model.actions ?? []), ...(model.nav ?? [])]) {
    const label = (meta.labels?.[action.id] || action.label || '').replace(/\s/g, '')
    if (/^(?:다음|통합|Daum)?검색(?:하기|버튼|열기)?$/i.test(label)) ids.add(action.id)
  }
  return ids
}

// 화면과 읽어 주기에 쓰는 종류 표시. 판정하지 못한 항목에는 붙이지 않는다.
export const typeMark = item => typeNames[item?.type] ? `[${typeNames[item.type]}]` : ''
export const spokenLabel = (item, label) => [typeNames[item?.type], label, item?.duration ? `재생 시간 ${item.duration}` : '', item?.price ? `${item.price}원` : '']
  .filter(Boolean).join(', ')
const typed = (action, meta) => {
  const kind = meta.types?.[action.id]
  return kind ? { ...action, type: kind.type, duration: kind.duration,
    label: kind.type === 'video' ? withoutDuration(action.label) : action.label } : action
}

// 같은 이름을 구별하려고 붙인 구역 이름은 그 구역 카드 안에서는 겹치므로 뗀다("뉴스 · 정치" → "정치").
export const withoutTitle = (label, title) => {
  const prefix = `${(title ?? '').slice(0, 37)} · `
  return title && label?.startsWith(prefix) && label.length > prefix.length ? label.slice(prefix.length) : label
}

export function buildEasyView(model, meta, { screen = 'home', expanded = {} } = {}) {
  const base = buildBaseView(model, meta, { expanded })
  const all = [...model.actions, ...model.nav.map(item => ({ ...item, kind: 'link' }))]
  const byId = new Map(all.map(action => [action.id, typed({
    ...buildAction(action), label: meta.labels?.[action.id] || action.label,
    icon: meta.icons?.[action.id], selected: meta.selectedTabs?.includes(action.id) ?? false,
  }, meta)]))
  const dialogIds = new Set(meta.dialog.actionIds)
  const accountIds = new Set(meta.accounts ?? all.filter(action => !dialogIds.has(action.id)
    && /(?:로그인|회원가입|log\s*in|sign\s*(?:in|up))$/i.test(action.label)).map(action => action.id))
  const searchIds = duplicateSearchIds(model, meta, base.search)
  const shortcutIds = new Set((meta.shortcuts ?? []).filter(id => !accountIds.has(id) && !searchIds.has(id)))
  const excluded = new Set([...dialogIds, ...accountIds, ...shortcutIds, ...searchIds])
  const categories = []
  const addGroup = (title, group) => {
    let category = categories.find(item => item.title === title)
    if (!category) {
      category = { key: group.key || title, title, groups: [], tabs: [], info: [] }
      categories.push(category)
    }
    category.groups.push(group)
    category.tabs.push(...group.tabs)
    category.info.push(...(meta.info ?? []).filter(info => info.section === group.sourceKey))
    return category
  }
  for (const section of meta.sections.flatMap(section => (section.actionGroups ?? [section.actionIds])
    .map(actionIds => ({ ...section, actionIds })))) {
    const actions = section.actionIds.filter(id => !excluded.has(id) && byId.has(id)).map(id => byId.get(id))
    if (!actions.length) continue
    const tabs = actions.filter(action => section.tabIds?.includes(action.id) || section.title === '분류')
    const title = section.displayTitle || (section.parentTitle && tabs.length ? section.parentTitle : section.title || '바로 가기')
    addGroup(title, { key: actions[0].id, sourceKey: section.actionIds[0], kind: section.kind,
      actions: actions.filter(action => !tabs.includes(action)), tabs })
  }
  for (const menu of meta.menus ?? []) {
    const actions = menu.items.map(item => ({ ...item, kind: 'link' }))
    if (!actions.length) continue
    const category = addGroup(menu.title, { key: `menu:${menu.title}`, kind: 'buttons', actions, tabs: [] })
    category.menu = true
  }
  // 같은 메뉴가 본문 바로가기와 겹쳐도 이름·주소가 같은 항목은 한 번만 보여 준다.
  for (const category of categories) {
    const ids = new Set()
    const links = new Set()
    const unique = action => {
      const href = action.href || meta.actionMemory?.[action.id]?.href
      const label = (action.label ?? '').replace(/\s*\(\d+번째\)$/, '')
      const key = href && `${label}\n${href}`
      if (ids.has(action.id) || key && links.has(key)) return false
      ids.add(action.id)
      if (key) links.add(key)
      return true
    }
    category.tabs = category.tabs.filter(unique)
    category.groups = category.groups.map(group => ({ ...group, actions: group.actions.filter(unique) }))
  }
  // 버튼이 1개뿐인 구역(예: 'OO부 뉴스 더보기')이 여럿이면 카드가 너무 많아지므로 한 카드로 모은다.
  const single = category => !category.menu && !category.tabs.length && !category.info.length
    && category.groups.reduce((sum, group) => sum + group.actions.length, 0) === 1
  const singles = categories.filter(single)
  if (singles.length >= 2) {
    const merged = { key: singles[0].key, title: '그 밖의 바로 가기', tabs: [], info: [],
      groups: singles.flatMap(category => category.groups) }
    categories.splice(categories.indexOf(singles[0]), 1, merged)
    for (const category of singles.slice(1)) categories.splice(categories.indexOf(category), 1)
  }
  // 페이지 글: 링크 제목을 모은 점 목록은 번호 버튼(한 줄에 하나)으로 바꾸고, 내용 없이 제목만 남은 블록은 뺀다.
  const pageActions = [...byId.values()].filter(action => !excluded.has(action.id) && Array.from(action.label ?? '').length >= 6)
  const linkOf = text => pageActions.find(action => text === action.label || text.startsWith(`${action.label} `))
  const pageGroups = []
  const pageBlocks = []
  for (const block of base.blocks) {
    if (block.type === 'list') {
      const linked = block.allItems.map(linkOf)
      if (linked.filter(Boolean).length * 2 >= linked.length) {
        const actions = [...new Map(linked.filter(Boolean).map(action => [action.id, action])).values()]
        if (actions.length) pageGroups.push({ key: `page-links-${block.id}`, kind: 'articles', actions, tabs: [] })
        continue
      }
    }
    pageBlocks.push(block)
  }
  const isHeading = block => block?.type === 'heading'
  const filled = pageBlocks.filter((block, i) => !isHeading(block) || (pageBlocks[i + 1] && !isHeading(pageBlocks[i + 1])))
  // 마지막에 남은 "오늘 09:58 기준" 같은 짧은 글 한 줄만으로는 카드를 만들지 않는다.
  const meaningful = filled.some(block => block.type !== 'heading' && (block.type !== 'paragraph' || Array.from(block.fullText).length >= 20))
  if (pageGroups.length || meaningful) categories.push({ key: '페이지 글', title: '페이지 글', groups: pageGroups, tabs: [], info: [],
    blocks: meaningful ? filled : [] })
  const inputs = base.inputs.filter(input => input.id !== base.search?.id)
  if (inputs.length) categories.push({ key: '입력칸', title: '입력칸', groups: [], tabs: [], info: [], inputs })
  // 펼쳐 둔 메뉴의 항목은 그 메뉴 카드에 이미 있다.
  const menuIds = new Set((meta.menus ?? []).flatMap(menu => menu.items.map(item => item.id)))
  const nav = model.nav.filter(item => !excluded.has(item.id) && !menuIds.has(item.id)).map(item => byId.get(item.id))
  if (nav.length) addGroup('사이트 메뉴', { key: nav[0].id, actions: nav, tabs: [], kind: 'buttons' })
  for (const category of categories) {
    const short = action => ({ ...action, label: withoutTitle(action.label, category.title) })
    category.tabs = category.tabs.map(short)
    category.groups = category.groups.map(group => ({ ...group, actions: group.actions.map(short) }))
    const items = [...category.tabs, ...category.groups.flatMap(group => group.actions), ...(category.blocks ?? []), ...(category.inputs ?? [])]
    category.count = items.length
    // 미리보기는 실제 글자만 쓴다 (블록 종류 이름 'list' 같은 내부 값은 보이지 않게).
    const previewText = item => item.label || item.text || item.items?.[0] || item.rows?.[0]?.join(' ') || item.alt || ''
    category.preview = items.map(previewText).filter(Boolean).slice(0, 3).join(' · ')
  }
  const numbers = []
  let next = 1
  const numbered = (item, kind = 'action', target = item.id) => {
    const no = next++
    numbers.push({ no, kind, target })
    return { ...item, no }
  }
  const selected = typeof screen === 'object' && categories.find(item => item.key === screen.section)
  if (selected) {
    numbers.push({ no: 0, kind: 'back', target: 'home' })
    const tabs = selected.tabs.map(item => numbered(item, 'tab'))
    let remaining = selected.groups.some(longGroup) ? 6 : 9
    let hiddenCount = 0
    const groups = selected.groups.map(group => {
      const shown = expanded[selected.key] ? group.actions : group.actions.slice(0, Math.max(0, remaining))
      remaining -= shown.length
      hiddenCount += group.actions.length - shown.length
      return { ...group, kind: longGroup(group) ? 'articles' : group.kind, actions: shown.map(item => numbered(item)) }
    })
    return { ...base, screen: 'detail', categories, numbers,
      detail: { ...selected, tabs, groups, hiddenCount,
        next: categories[categories.indexOf(selected) + 1] ?? null } }
  }
  const dialog = base.dialog ? { ...base.dialog, actions: base.dialog.actions.map(item => numbered(item)) } : null
  const search = base.search ? { ...base.search, submitNo: numbered({ id: base.search.id }, 'search').no } : null
  const shortcuts = [...shortcutIds].filter(id => byId.has(id)).map(id => numbered(byId.get(id)))
  const cards = categories.map(item => numbered(item, 'card', item.key))
  const accounts = [...accountIds].filter(id => byId.has(id)).map(id => numbered(byId.get(id)))
  return { ...base, screen: 'home', categories, numbers,
    home: { dialog, summary: base.summary, search, info: (meta.info ?? []).slice(0, 2),
      shortcuts, cards, accounts, hiddenNote: [
        meta.hidden.ads > 0 ? `광고 ${meta.hidden.ads}개` : '',
        meta.hidden.controls > 0 ? `화면 도구 ${meta.hidden.controls}개` : '',
      ].filter(Boolean).join(', ').replace(/(.+)/, '$1는 숨겼어요') } }
}

// 기사·상품·글처럼 제목이 긴 묶음은 한 줄에 하나(ArticleList)로 그린다. 짧은 버튼만 여러 칸.
export function longGroup(group) {
  if (['articles', 'headline', 'product', 'feed'].includes(group.kind) || ['headline', 'product', 'feed'].includes(group.role)) return true
  const labels = group.actions.map(action => Array.from(action.label ?? '').length)
  return labels.length > 0 && labels.filter(length => length >= 15).length * 2 > labels.length
}

export function collectionSignature(model, meta) {
  return JSON.stringify([model.title, model.actions, model.blocks, model.inputs, model.nav, meta])
}
