// 수집된 상태 문구만 그림으로 바꾼다. 지역명이나 새 날씨 정보는 만들지 않는다.
export function weatherIcon(state = '') {
  if (/눈|설/.test(state)) return '❄'
  if (/천둥|번개/.test(state)) return '⛈'
  if (/비|소나기/.test(state)) return '🌧'
  if (/흐림|구름|안개/.test(state)) return '☁'
  if (/맑음|쾌청/.test(state)) return '☀'
  return '🌡'
}

export function dustSegments(text = '') {
  const parts = []
  const pattern = /(초미세먼지|미세먼지)\s*[:：]?\s*(매우\s*나쁨|나쁨|보통|좋음)/g
  const levels = { 좋음: 'good', 보통: 'normal', 나쁨: 'bad', 매우나쁨: 'very-bad' }
  let end = 0
  for (const match of text.matchAll(pattern)) {
    if (match.index > end) parts.push({ text: text.slice(end, match.index), level: '' })
    parts.push({ text: match[0], level: levels[match[2].replace(/\s/g, '')] })
    end = match.index + match[0].length
  }
  if (end < text.length) parts.push({ text: text.slice(end), level: '' })
  return parts
}
