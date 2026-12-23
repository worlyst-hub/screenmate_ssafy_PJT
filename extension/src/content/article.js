const articleType = /^(?:News|Reportage|Analysis|Opinion|Review)?(?:News)?Article$/

function hasArticleData(data) {
  if (Array.isArray(data)) return data.some(hasArticleData)
  if (!data || typeof data !== 'object') return false
  return [data['@type']].flat().some(type => articleType.test(type)) || hasArticleData(data['@graph'])
}

// 영상 한 편·사진 기사·안쪽 틀에 든 글은 다시 정리하면 내용이 빠지므로 원본으로 둔다.
function showsOneItem(doc) {
  const win = doc.defaultView
  const { pathname } = doc.location
  const type = doc.querySelector('meta[property="og:type"]')?.content?.trim().toLowerCase() ?? ''
  if (/^video\./.test(type) || /\/(?:shorts|reels?|watch|loop)(?:\/|$)/i.test(pathname)) return true
  if (/\/(?:viewer|photos?|gallery)\/[^?#]*\d/i.test(pathname) && doc.querySelector('meta[property="og:title"]')) return true
  if (!win) return false
  const covers = (el, width, height) => {
    const box = el.getBoundingClientRect()
    return box.width >= win.innerWidth * width && box.height >= win.innerHeight * height
      && box.top < win.innerHeight && box.bottom > 0
  }
  if ([...doc.querySelectorAll('video')].some(video => covers(video, 0.25, 0.6))) return true
  // 바깥 문서에는 글이 거의 없고 안쪽 틀이 화면을 채우는 페이지(카페 글 등)는 바깥만 읽으면 비어 버린다.
  return [...doc.querySelectorAll('iframe[src]')].some(frame => /^https?:/i.test(frame.src) && covers(frame, 0.8, 0.8))
    && (doc.body?.innerText ?? doc.body?.textContent ?? '').replace(/\s+/g, '').length < 300
}

// 페이지가 스스로 밝힌 정보로만 기사 한 편을 보는 페이지인지 판단한다. 사이트 이름으로 나누지 않는다.
export function isArticlePage(doc = document) {
  // 첫 화면까지 article로 표시하는 사이트가 있어 주소가 맨 앞(/)이면 기사로 보지 않는다.
  if (doc.location?.pathname === '/') return false
  const type = doc.querySelector('meta[property="og:type"]')?.content?.trim().toLowerCase()
  if (type === 'article' || showsOneItem(doc)) return true
  return [...doc.querySelectorAll('script[type="application/ld+json"]')].some(script => {
    try { return hasArticleData(JSON.parse(script.textContent)) } catch { return false }
  })
}
