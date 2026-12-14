import { isNoise } from './noise.js'
import { isVisible } from './visible.js'

function parseColor(value, doc) {
  const text = String(value ?? '').trim()
  const hex = text.match(/^#([\da-f]{3}|[\da-f]{6})$/i)
  if (hex) {
    const digits = hex[1].length === 3
      ? Array.from(hex[1], digit => digit + digit).join('') : hex[1]
    return [0, 2, 4].map(index => parseInt(digits.slice(index, index + 2), 16))
  }

  const rgb = text.match(/^rgba?\(([^)]+)\)$/i)
  if (rgb) {
    const parts = rgb[1].split(/[,\s/]+/).filter(Boolean)
    if (parts.length > 3 && parseFloat(parts[3]) !== 1 && parts[3] !== '100%') {
      return null
    }
    const channels = parts.slice(0, 3).map(part =>
      Math.round(parseFloat(part) * (part.endsWith('%') ? 2.55 : 1)),
    )
    return channels.length === 3 && channels.every(channel =>
      Number.isFinite(channel) && channel >= 0 && channel <= 255,
    ) ? channels : null
  }

  if (doc && text) {
    const probe = doc.createElement('span')
    probe.style.color = text
    if (probe.style.color) {
      return parseColor(doc.defaultView.getComputedStyle(probe).color)
    }
  }
  return null
}

function toHex(channels) {
  return `#${channels.map(channel => channel.toString(16).padStart(2, '0')).join('')}`
}

function luminance(channels) {
  const linear = channels.map(channel => {
    const value = channel / 255
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4
  })
  return linear[0] * 0.2126 + linear[1] * 0.7152 + linear[2] * 0.0722
}

function isSaturated(color) {
  if (!color) return false
  const max = Math.max(...color) / 255
  const min = Math.min(...color) / 255
  if (max === min) return false
  const saturation = (max - min) / (1 - Math.abs(max + min - 1))
  return saturation >= 0.25
}

export function contrastRatio(a, b) {
  const first = luminance(parseColor(a) ?? [0, 0, 0])
  const second = luminance(parseColor(b) ?? [0, 0, 0])
  return (Math.max(first, second) + 0.05) / (Math.min(first, second) + 0.05)
}

function darkenForWhite(color) {
  let channels = color
  while (contrastRatio(toHex(channels), '#ffffff') < 4.5) {
    channels = channels.map(channel => Math.floor(channel * 0.95))
  }
  return toHex(channels)
}

export function pickSiteColor(doc) {
  const theme = parseColor(doc.querySelector('meta[name="theme-color"]')?.content, doc)
  if (theme) return darkenForWhite(theme)

  const usable = el => {
    for (let current = el; current; current = current.parentElement) {
      if (isNoise(current)) return false
    }
    return isVisible(el)
  }
  const upper = doc.querySelectorAll('header, header *, body > div, body > section, body > nav')
  for (const el of upper) {
    if (!usable(el)) continue
    const rect = el.getBoundingClientRect()
    if (rect.top < 0 || rect.top > Math.min(300, doc.defaultView.innerHeight / 2)) continue
    const color = parseColor(doc.defaultView.getComputedStyle(el).backgroundColor, doc)
    if (isSaturated(color) && contrastRatio(toHex(color), '#ffffff') >= 3) {
      return darkenForWhite(color)
    }
  }

  const counts = new Map()
  for (const el of doc.querySelectorAll('a[href], button, [role="button"]')) {
    if (!usable(el)) continue
    const style = doc.defaultView.getComputedStyle(el)
    const background = parseColor(style.backgroundColor, doc)
    const foreground = parseColor(style.color, doc)
    const color = el.matches('a[href]') || !isSaturated(background)
      ? foreground : background
    if (!isSaturated(color)) continue
    const key = toHex(color)
    counts.set(key, (counts.get(key) ?? 0) + 1)
  }
  const common = Array.from(counts).sort((a, b) => b[1] - a[1])[0]?.[0]
  return darkenForWhite(parseColor(common ?? '#17337A'))
}
