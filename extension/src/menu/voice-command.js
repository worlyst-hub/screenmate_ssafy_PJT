// 화면 조작은 명시적으로 고른 명령만 기존 실행기에 넘긴다.
export function voiceCommand(input) {
  const text = input.replace(/\s+/g, '').replace(/[.!]+$/, '')
  if (/^뒤로(가|가줘)?$/.test(text)) return { action: 'BACK' }
  const search = input.trim().match(/^(.+?)\s*검색\s*해\s*줘[.!]*$/)
  if (search?.[1].trim()) return { action: 'SEARCH', query: search[1].trim() }
  const digits = '영일이삼사오육칠팔구'
  const numbered = text.replace(/^([일이삼사오육칠팔구])번/, (_, digit) => digits.indexOf(digit) + '번')
  const number = numbered.match(/^([1-9]\d?)번(?:을)?(열어줘|눌러(?:줘|주세요)?|클릭(?:해줘)?|선택(?:해줘)?)?$/)
  if (number) return { action: 'OPEN', target: number[1] }
  if (/^글(자|씨)(를)?(크게|키워줘)$/.test(text)) return { action: 'ZOOM', direction: 'in' }
  if (/^글(자|씨)(를)?(작게|줄여줘)$/.test(text)) return { action: 'ZOOM', direction: 'out' }
  if (/^(아래로|내려줘)$/.test(text)) return { action: 'SCROLL', direction: 'down' }
  if (/^(위로|올려줘)$/.test(text)) return { action: 'SCROLL', direction: 'up' }
  if (/^번호(표시|보여줘|켜줘)$/.test(text)) return { action: 'MODE', value: 'badge' }
  if (/^번호(숨겨줘|꺼줘)$/.test(text)) return { action: 'MODE', value: 'off' }
  if (/^쉬운화면켜(줘)?$/.test(text)) return { action: 'MODE', value: 'easy' }
  if (/^쉬운화면꺼(줘)?$/.test(text)) return { action: 'MODE', value: 'off' }
  if (/^요약(해줘|듣기)?$/.test(text)) return { action: 'SUMMARIZE' }
  return null
}
