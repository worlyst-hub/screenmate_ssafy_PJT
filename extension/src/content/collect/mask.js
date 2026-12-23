export function maskText(text) {
  const hide = match => match.replace(/[^\s-]/g, '*')
  return String(text ?? '')
    .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, hide)
    .replace(/(?<!\d)\d{6}[\s-]?[1-8]\d{6}(?!\d)/g, hide)
    .replace(/(?<!\d)(?:\d{4}[ -]?){3}\d{4}(?!\d)/g, hide)
    .replace(/(?<!\d)(?:\+82[ -]?(?:10|[2-6]\d?)|0(?:1[016789]|2|[3-6]\d|70))[ -]?\d{3,4}[ -]?\d{4}(?!\d)/g,
      (number, offset, source) => {
        const landline = /^(?:02|0(?:3[1-3]|4[1-4]|5[1-5]|6[1-4]))[ -]?\d{3,4}[ -]?\d{4}$/.test(number)
        const context = source.slice(Math.max(0, offset - 30), offset)
        return landline && /콜센터|고객센터|대표번호|대표전화|민원안내|상담전화/.test(context) ? number : hide(number)
      })
}
