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
  const text = blocks.map(block => block.text).join('\n');
  let hash = 2166136261;
  for (const character of text) hash = Math.imul(hash ^ character.codePointAt(0), 16777619);
  return {
    url: location.origin + location.pathname,
    title: document.title.trim().slice(0, 200) || '현재 페이지',
    content_hash: (hash >>> 0).toString(16),
    captured_at: new Date().toISOString(),
    blocks,
    actions: [],
    inputs: [],
    nav: [],
  };
}

