// 항목이 많은 카테고리를 하위 묶음으로 나눌 때 쓰는 낱말 사전.
// 사이트 이름이 아니라 항목 이름에 든 낱말로만 나눈다. 앞 묶음부터 먼저 맞춘다.
export const categoryWords = [
  { name: '증명서 발급', words: ['증명', '등본', '초본', '대장', '원부', '확인서', '증명서', '사실확인'] },
  { name: '신청하기', words: ['신청', '신고', '재발급', '등록', '변경', '접수'] },
  { name: '세금', words: ['세금', '납세', '지방세', '국세', '환급', '납부'] },
  { name: '복지·지원', words: ['지원', '수당', '복지', '돌봄', '급여', '연금', '바우처'] },
  { name: '예약·조회', words: ['예약', '조회', '열람', '검색'] },
]

export const etcName = '그 밖의 것'

export function wordGroup(label = '') {
  const text = label.replace(/\s/g, '')
  return categoryWords.find(group => group.words.some(word => text.includes(word)))?.name ?? null
}
