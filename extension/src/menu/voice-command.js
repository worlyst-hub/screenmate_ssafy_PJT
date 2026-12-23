// 화면 조작은 명시적으로 고른 명령만 기존 실행기에 넘긴다.
export function voiceCommand(input) {
  const normalized = input.normalize('NFKC')
  // 숫자 사이 구분자를 지워 다른 번호를 실행하지 않는다.
  const ambiguous = /\d[\s,]+\d/.test(normalized)
  const text = normalized.replace(/[\s,]+/g, '').replace(/[.!?。]+$/, '')
  if (/^뒤로(?:가(?:줘|주세요)?)?$/.test(text)) return { action: 'BACK' }
  const search = input.trim().match(/^(?:다음에서\s*)?(.+?)\s*(?:검색\s*(?:해\s*(?:줘|주세요)?)?|찾아\s*(?:줘|주세요))[.!?]*$/)
  if (search?.[1].trim()) return { action: 'SEARCH', query: search[1].trim() }
  const digits = '영일이삼사오육칠팔구'
  const number = text.match(/^(?:화면의?)?([1-9]\d?|[일이삼사오육칠팔구]?십[일이삼사오육칠팔구]?|[일이삼사오육칠팔구])번(?:째)?(?:버튼|카드|링크)?(?:을|를)?(?:좀)?(?:(?:열어|눌러|터치해?|클릭해?|선택해?)(?:줘|주세요|줄래|줄래요|봐)?)?$/)
  if (number && !ambiguous) {
    const raw = number[1]
    const [ten, unit] = raw.split('십')
    const target = Number(raw) || (unit === undefined ? digits.indexOf(raw)
      : (ten ? digits.indexOf(ten) : 1) * 10 + (unit ? digits.indexOf(unit) : 0))
    return { action: 'OPEN', target: String(target) }
  }
  if (/^글(자|씨)(를)?(크게|키워줘)$/.test(text)) return { action: 'ZOOM', direction: 'in' }
  if (/^글(자|씨)(를)?(작게|줄여줘)$/.test(text)) return { action: 'ZOOM', direction: 'out' }
  if (/^(아래로|(?:아래로)?내려(?:줘|주세요))$/.test(text)) return { action: 'SCROLL', direction: 'down' }
  if (/^(위로|(?:위로)?올려(?:줘|주세요))$/.test(text)) return { action: 'SCROLL', direction: 'up' }
  if (/^번호(표시|보여줘|켜줘)$/.test(text)) return { action: 'MODE', value: 'badge' }
  if (/^번호(숨겨줘|꺼줘)$/.test(text)) return { action: 'MODE', value: 'off' }
  if (/^쉬운화면켜(줘)?$/.test(text)) return { action: 'MODE', value: 'easy' }
  if (/^쉬운화면꺼(줘)?$/.test(text)) return { action: 'MODE', value: 'off' }
  if (/^(?:(?:(?:이|현재|지금)?(?:기사|페이지|화면|사이트|내용|글)|여기(?:내용)?)(?:을|를)?)?요약(해줘|해주세요|듣기)?$/.test(text)) return { action: 'SUMMARIZE' }
  return null
}
