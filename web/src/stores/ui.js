import { defineStore } from 'pinia'

function normalizeScale(value) {
  const number = Number(value)
  return Number.isFinite(number) ? Math.round(Math.min(2, Math.max(1, number)) * 10) / 10 : 1
}

export const useUiStore = defineStore('ui', {
  state: () => ({
    fontScale: normalizeScale(localStorage.getItem('sm_font_scale') ?? 1),
    highContrast: localStorage.getItem('sm_high_contrast') === 'true',
  }),
  actions: {
    setFontScale(value) {
      this.fontScale = normalizeScale(value)
      localStorage.setItem('sm_font_scale', String(this.fontScale))
      document.documentElement.style.setProperty('--sm-font-scale', String(this.fontScale))
    },
    // 설정의 고대비를 웹 화면에도 맞춘다 (<html data-contrast="high">)
    setHighContrast(value) {
      this.highContrast = Boolean(value)
      localStorage.setItem('sm_high_contrast', String(this.highContrast))
      document.documentElement.dataset.contrast = this.highContrast ? 'high' : 'normal'
    },
    initialize() {
      document.documentElement.style.setProperty('--sm-font-scale', String(this.fontScale))
      document.documentElement.dataset.contrast = this.highContrast ? 'high' : 'normal'
    },
  },
})
