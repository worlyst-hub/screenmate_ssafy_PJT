export const actionSelector = 'a[href], button, [role="button"], [role="link"], [role="tab"], input[type="button"], input[type="submit"], input[type="reset"], summary'

export function classify(el) {
  if (el.matches(actionSelector)) return 'action'
  if (el.matches('textarea, select') || (el.tagName === 'INPUT'
    && ['text', 'search', 'email', 'tel', 'number', 'url', 'password'].includes(el.type))) {
    return 'input'
  }
  if (el.matches('nav, [role="navigation"]')) return 'nav'
  if (el.matches('h1, h2, h3, h4, h5, h6, [role="heading"][aria-level]')) {
    return 'heading'
  }
  if (el.matches('ul, ol')) return 'list'
  if (el.tagName === 'TABLE') return 'table'
  if (el.tagName === 'IMG') return 'image'
  if (el.matches('p, blockquote, pre, figcaption, dd')) return 'paragraph'

  const hasBlockChild = Array.from(el.children).some(child => child.matches(
    'address, article, aside, blockquote, div, dl, fieldset, figure, footer, form, h1, h2, h3, h4, h5, h6, header, hr, main, nav, ol, p, pre, section, table, ul',
  ))
  const ownText = Array.from(el.childNodes)
    .filter(child => child.nodeType === 3)
    .map(child => child.nodeValue)
    .join('').replace(/\s+/g, ' ').trim()
  if (el.matches('div, span, section, article, dt, li') && !hasBlockChild
    && ownText.length >= 20) {
    return 'paragraph'
  }
  return null
}
