import { normalizeText } from './label.js'

const badgePattern = /^(?:재생\s*시간\s*)?(\d{1,2}(?::\d{2}){1,2})$/
const leadPattern = /^(?:재생하기\s*)?(?:재생\s*시간\s*)?(\d{1,2}(?::\d{2}){1,2})\s+(?=\S)/
const pricePattern = /(\d{1,3}(?:,\d{3})+|\d{3,})\s*원/
const videoAddress = /^https?:\/\/(?:[\w-]+\.)*(?:youtube\.com\/(?:watch|shorts)|youtu\.be\/|tv\.kakao\.com\/|vimeo\.com\/\d)|\/(?:shorts|vclip|video|videos|clip)\/[^?#]*\d/i
const articleAddress = /\/v\/[\w-]{6,}|\/(?:article|articles|newsview|news)\/[^?#]*\d{4,}|articleview|[?&](?:aid|articleid|idxno)=\d+/i

const clockWords = /경기|분석|예정|중계/

export const typeNames = { video: '영상', article: '기사', product: '쇼핑' }

// 재생시간은 짧은 표시 요소이거나 이름 맨 앞에 붙은 것만 본다. "19 : 00 경기" 같은 시각은 재생시간이 아니다.
export function durationOf(box) {
  for (const el of [box, ...box.querySelectorAll('span, em, strong, time, div, i')]) {
    if (el.childElementCount > 2) continue
    const text = normalizeText(el.textContent)
    const match = text.match(badgePattern)
    if (!match) continue
    // "19:00" 같은 경기 시각과 구분하려고, 사진 위에 얹힌 표시이거나 재생시간이라고 밝힌 것만 쓴다.
    let near = el
    for (let depth = 0; depth < 3 && near !== box && !near.querySelector('img'); depth += 1) near = near.parentElement
    if (/^재생/.test(text) || (near !== el && near.querySelector('img') && !clockWords.test(box.textContent))) return match[1]
  }
  return ''
}

// 항목 한 칸의 종류. 근거가 없으면 빈 값을 돌려주고 추측하지 않는다.
export function itemType(link, { box = link, title = '' } = {}) {
  const text = normalizeText(box.textContent)
  const href = link.matches('a[href]') ? link.href : ''
  // 기사 제목의 "310억 원"·"13,000원 인상"만으로는 상품이 되지 않게 판매 단서를 함께 본다.
  if (pricePattern.test(text) && (/배송비|무료\s*배송|최저가|판매가|할인가|장바구니|구매/.test(text) || /쇼핑|상품/.test(title))) {
    return { type: 'product', duration: '', price: text.match(pricePattern)[1] }
  }
  const lead = clockWords.test(text) ? null : normalizeText(link.textContent).match(leadPattern)
  const duration = durationOf(box) || lead?.[1] || ''
  if (duration || videoAddress.test(href) || (/^(?:동영상|영상|다음\s*루프|하이라이트\s*영상)$/.test(title) && box.querySelector('img'))) {
    return { type: 'video', duration }
  }
  if (articleAddress.test(href) || (/뉴스|기사|소식/.test(title) && href && normalizeText(link.textContent).length >= 15)) return { type: 'article', duration: '' }
  return { type: '', duration: '' }
}

// 재생시간은 따로 보여 주므로 제목 앞에서 뗀다.
export const withoutDuration = label => {
  const text = (label ?? '').replace(leadPattern, '').replace(/^재생하기\s+/, '').trim()
  return text || label
}

export const majorityType = items => ['product', 'video', 'article']
  .find(type => items.length && items.filter(item => item.type === type).length * 2 > items.length) ?? ''

const shareName = /^(?:(?:페이스북|facebook|트위터|twitter|x|카카오톡|카카오스토리|네이버\s*밴드|밴드|톡)(?:\s*(?:으로|에|로))?(?:\s*(?:바로\s*)?공유(?:하기)?)?|공유(?:하기)?|(?:링크|url|주소)\s*복사(?:하기)?)$/i
export const isShareLabel = label => shareName.test((label ?? '').replace(/\s*\(\d+번째\)$/, '').split(' · ').at(-1).trim())
