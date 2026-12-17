import { defineStore } from 'pinia'

function normalizeScale(value) {
  const number = Number(value)
  return Number.isFinite(number) ? Math.round(Math.min(2, Math.max(1, number)) * 10) / 10 : 1
}

export const useUiStore = defineStore('ui', {
  state: () => ({ fontScale: normalizeScale(localStorage.getItem('sm_font_scale') ?? 1) }),
  actions: {
    setFontScale(value) {
      this.fontScale = normalizeScale(value)
      localStorage.setItem('sm_font_scale', String(this.fontScale))
      document.documentElement.style.setProperty('--sm-font-scale', String(this.fontScale))
    },
    initialize() {
      document.documentElement.style.setProperty('--sm-font-scale', String(this.fontScale))
    },
  },
})
