const articleType = /^(?:News|Reportage|Analysis|Opinion|Review)?(?:News)?Article$/

function hasArticleData(data) {
  if (Array.isArray(data)) return data.some(hasArticleData)
  if (!data || typeof data !== 'object') return false
  return [data['@type']].flat().some(type => articleType.test(type)) || hasArticleData(data['@graph'])
}

// 페이지가 스스로 밝힌 정보로만 기사 한 편을 보는 페이지인지 판단한다. 사이트 이름으로 나누지 않는다.
export function isArticlePage(doc = document) {
  // 첫 화면까지 article로 표시하는 사이트가 있어 주소가 맨 앞(/)이면 기사로 보지 않는다.
  if (doc.location?.pathname === '/') return false
  const type = doc.querySelector('meta[property="og:type"]')?.content?.trim().toLowerCase()
  if (type === 'article') return true
  return [...doc.querySelectorAll('script[type="application/ld+json"]')].some(script => {
    try { return hasArticleData(JSON.parse(script.textContent)) } catch { return false }
  })
}
