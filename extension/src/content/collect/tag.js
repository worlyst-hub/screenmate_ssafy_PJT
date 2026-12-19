export function tagElement(el, prefix, next) {
  const existing = el.getAttribute('data-sm-id')
  if (existing) return existing

  const id = `${prefix}${next()}`
  el.setAttribute('data-sm-id', id)
  return id
}
