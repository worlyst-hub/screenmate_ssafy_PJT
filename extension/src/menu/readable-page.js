import { contentKey } from '../shared/content-key.js'
export function collectPage() {
  const selected = window.getSelection()?.toString().trim();
  const main = document.querySelector('#center_col') ??
    document.querySelector('article, main, [role="main"], #content') ?? document.body;
  const excluded = 'nav, footer, aside, form, [role="navigation"], [role="banner"], [aria-hidden="true"], [hidden], [inert], textarea, [contenteditable]';
  const clean = text => text.replace(/\s+/g, ' ').trim();
  const isVisible = node => {
    if (node.closest(excluded)) return false;
    if (node.checkVisibility) return node.checkVisibility({ opacityProperty: true, visibilityProperty: true });
    return Boolean(node.getClientRects().length && getComputedStyle(node).visibility === 'visible');
  };
  const seen = new Set();
  const blocks = [];
  let remaining = 8000;
  function add(type, value, level) {
    const text = clean(value);
    if (text.length < 3 || seen.has(text) || remaining < 80 || blocks.length >= 40) return;
    seen.add(text);
    const limited = text.slice(0, Math.min(750, remaining));
    blocks.push({ id: 'b' + (blocks.length + 1), type, ...(level ? { level } : {}), text: limited });
    remaining -= limited.length;
  }
  if (selected) {
    for (const line of selected.split(/\n+/)) add('paragraph', line);
  } else {
    if (location.hostname === 'www.daum.net' && location.pathname === '/') {
      // 포털의 메뉴·광고보다 현재 보이는 기사 제목을 우선한다.
      for (const link of document.querySelectorAll('a[href*="v.daum.net/v/"], a[href*="news.daum.net/"]')) {
        if (!isVisible(link)) continue
        const headline = clean(link.innerText || link.getAttribute('aria-label') || '')
        if (headline.length >= 12 && headline.length <= 150) add('paragraph', headline)
        if (blocks.length >= 10) break
      }
      if (blocks.length >= 2) return makePage(blocks)
    }
    for (const node of main.querySelectorAll('h1,h2,h3,p,li,[data-sncf],.VwiC3b')) {
      if (!isVisible(node) || (node.matches('li') && node.querySelector('p,li'))) continue;
      add(/^H[1-3]$/.test(node.tagName) ? 'heading' : 'paragraph', node.innerText || '', Number(node.tagName[1]));
    }
    if (!blocks.some(block => block.type === 'paragraph' && block.text.length > 14)) {
      for (const line of (main.innerText || '').split(/\n+/)) {
        if (line.trim().length > 14) add('paragraph', line);
      }
    }
  }
  return makePage(blocks)
}

function makePage(blocks) {
  const text = blocks.map(block => block.text).join('\n');
  return {
    url: location.origin + location.pathname,
    title: document.title.trim().slice(0, 200) || '현재 페이지',
    content_hash: contentKey(text),
    captured_at: new Date().toISOString(),
    blocks,
    actions: [],
    inputs: [],
    nav: [],
  };
}


// 자동 읽기는 서버로 보내지 않고 제목과 관련된 문장과 일정·숫자가 있는 문장을 우선한다.
export function localHighlights(page) {
  const words = page.title?.match(/[가-힣a-z0-9]{2,}/gi) ?? []
  const lines = page.blocks.filter(block => block.type === 'paragraph')
    .flatMap(block => block.text.split(/(?<=[.!?])\s+/))
    .map(line => line.trim())
    .filter(line => line.length >= 12 && !/이용약관|개인정보처리방침|광고 문의|쿠키|로그인하세요/.test(line))
  const unique = [...new Set(lines)]
  return unique.map((line, index) => ({ line, index,
    score: words.filter(word => line.includes(word)).length + Number(/신청|기간|대상|예약|지원|\d+월|\d+일/.test(line)),
  })).sort((a, b) => b.score - a.score).slice(0, unique.length > 2 ? 2 : 1)
    .sort((a, b) => a.index - b.index).map(({ line }) => line.length > 115 ? line.slice(0, 114) + '…' : line).join(' ')
}
