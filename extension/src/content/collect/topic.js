// 사이트와 무관한 주소 단어만 화면 분류에 사용한다.
export const topicNames = {
  news: '뉴스', sports: '스포츠', entertain: '연예', enter: '연예', star: '연예',
  finance: '금융', stock: '금융', shopping: '쇼핑', shop: '쇼핑', store: '쇼핑',
  cafe: '카페', blog: '블로그', mail: '메일', map: '지도', weather: '날씨',
  music: '음악', movie: '영화', game: '게임', book: '책', health: '건강',
  travel: '여행', job: '일자리', land: '부동산', realestate: '부동산',
  auto: '자동차', car: '자동차', edu: '교육', kids: '어린이', help: '고객센터', cs: '고객센터',
  entertainment: '연예', community: '커뮤니티', government: '공공서비스', food: '음식',
}

const serverTopics = new Set(['news', 'sports', 'entertainment', 'finance', 'shopping',
  'blog', 'weather', 'map', 'mail', 'community', 'government', 'health', 'travel', 'food'])
const serverAliases = new Map([
  ['entertain', 'entertainment'], ['enter', 'entertainment'], ['star', 'entertainment'],
  ['stock', 'finance'], ['shop', 'shopping'], ['store', 'shopping'], ['cafe', 'community'],
])

export function toServerTopic(key) {
  const topic = serverAliases.get(key) ?? key
  return serverTopics.has(topic) ? topic : ''
}

// "뉴스"·"경제" 같은 탭 이름을 서버 주제로 바꾼다. "많이 본"처럼 주제가 아닌 이름은 빈 값이다.
export function topicFromLabel(label = '') {
  const name = label.trim()
  if (/^(?:경제|증권|금융)$/.test(name)) return 'finance'
  return toServerTopic(Object.keys(topicNames).find(key => topicNames[key] === name && toServerTopic(key)))
}

// 사전 단어와 같거나, 4자 이상 사전 단어로 시작하는 주소 단어를 사전 단어로 바꾼다
function topicKey(word) {
  return Object.keys(topicNames).find(key => word === key || (key.length >= 4 && word.startsWith(key))) ?? null
}

export function linkDestination(el) {
  const empty = { topic: '', domain: '', subdomain: '' }
  const href = el.getAttribute('href')?.trim()
  if (!el.matches('a[href], [role="link"][href]') || !href || href.startsWith('#')) return empty
  try {
    let url = new URL(href, el.ownerDocument.baseURI)
    if (!/^https?:$/.test(url.protocol)) return empty
    const visited = new Set()
    while (!visited.has(url.href)) {
      visited.add(url.href)
      const target = ['url', 'u', 'target', 'redirect', 'returnUrl']
        .map(key => url.searchParams.get(key)).find(value => /^https?:\/\//i.test(value ?? ''))
      if (!target) break
      url = new URL(target)
    }
    const parts = url.hostname.split('.')
    const countrySuffix = /^(?:co|go|or|ne|ac|com|net|org|gov|edu)\.[a-z]{2}$/.test(parts.slice(-2).join('.'))
    const length = countrySuffix ? 3 : 2
    const domain = parts.slice(-length).join('.')
    // 하위 도메인 단어 중 사전에 있는 단어를 먼저 쓴다 (top.cafe.daum.net → cafe, shoppinghow → shopping)
    const subParts = parts.slice(0, -length).filter(part => !['www', 'm'].includes(part))
    const known = subParts.map(topicKey).find(Boolean)
    const subdomain = known ?? subParts[0] ?? ''
    const path = decodeURIComponent(url.pathname.split('/').filter(Boolean)[0] ?? '').toLowerCase()
    const topic = subdomain || (/^\d+$|^(?:index|main)(?:\..*)?$|\.(?:do|php)$/i.test(path) ? '' : path)
    return { topic, domain, subdomain }
  } catch { return empty }
}

export function splitTopics(group, headingFor) {
  const entries = group.candidates.map(candidate => ({ candidate, ...linkDestination(candidate.el) }))
  // role="button"이 붙은 링크도 주소가 있으면 링크로 본다
  const links = entries.filter(entry => entry.candidate.kind === 'link' || entry.candidate.el.matches?.('a[href]'))
  const topics = new Set(links.map(entry => entry.topic).filter(Boolean))
  const counts = [...topics].map(topic => links.filter(entry => entry.topic === topic).length)
  const external = links.filter(entry => entry.domain && !entry.subdomain)
  // 같은 사이트의 서로 다른 서비스(news.·shopping.·cafe.)는 1개씩이어도 나눈다.
  // 모음(언론사마다 다른 기사)은 등록 도메인이 여러 개일 때만으로 본다.
  // 경로 단어(/slide1 등)로 갈린 것은 해당하지 않는다 — 하위 도메인이 서로 다른 서비스일 때만.
  // 이름이 짧은 서비스 링크(뉴스 홈·쇼핑)는 가는 사이트가 달라도(daum.net·kakao.com) 서비스로 본다.
  // 이름이 긴 기사 목록은 그대로 모음 예외를 적용한다.
  const shortNames = links.every(entry => Array.from(entry.candidate.label ?? '').length < 20)
  const sameSite = (new Set(links.map(entry => entry.domain).filter(Boolean)).size === 1 || shortNames)
    && links.filter(entry => entry.topic).every(entry => entry.subdomain)
  if (topics.size < 2 || (!sameSite && !counts.some(count => count >= 2))
    || (!sameSite && topics.size >= links.length * 0.6)
    || new Set(external.map(entry => entry.domain)).size > 1) {
    return [{ ...group, topic: topics.size === 1 ? [...topics][0] : '' }]
  }
  const groups = new Map()
  let previous = links.find(entry => entry.topic)?.topic
  for (const entry of entries) {
    const topic = entry.topic || previous
    if (!groups.has(topic)) groups.set(topic, { ...group, topic, candidates: [] })
    groups.get(topic).candidates.push(entry.candidate)
    previous = topic
  }
  const matching = [...topics].find(topic => topicNames[topic] === group.title)
  return [...groups.values()].map((part, index) => {
    const heading = part.candidates.map(candidate => headingFor(candidate.el, group.box)).find(Boolean)
    // 상자 공통 제목이 다른 주제에 전파되지 않도록 주소 사전으로 보완한다.
    // 상자 제목이 주제 이름(금융 등)인데 맞는 묶음이 없으면 어느 묶음도 그 이름을 갖지 않는다.
    const titleIsTopic = Object.values(topicNames).includes(group.title)
    const keepOriginal = matching ? part.topic === matching : index === 0 && !titleIsTopic
    const title = heading && heading !== group.title ? heading
      : keepOriginal ? group.title : topicNames[part.topic] || (titleIsTopic ? '바로 가기' : group.title)
    return { ...part, title, topicSplit: true }
  })
}
