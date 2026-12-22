// NH에는 웹 로그인 동기화가 없어 본문을 전송하지 않고 내장 사전을 사용한다.
import terms from '../../../backend/lexicon/fixtures/easy_terms.json' with { type: 'json' }

const dictionary = new Map(terms.map(({ fields }) => [fields.term.toLowerCase(), fields]))
const words = [...dictionary.keys()].sort((a, b) => b.length - a.length)
  .map(word => word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')
const particles = '은|는|이|가|을|를|에|에서|의|와|과|로|으로|도|만|부터|까지|에는|에서는|으로는|보다|처럼'
const pattern = new RegExp(String.raw`(?<![\p{L}\p{N}_])(?:${words})(?=(?:${particles})?(?![\p{L}\p{N}_]))`, 'giu')

export function glossary(text) {
  const found = new Set()
  for (const [word] of text.matchAll(pattern)) {
    const entry = dictionary.get(word.toLowerCase())
    if (entry) found.add(entry)
  }
  return [...found]
}
