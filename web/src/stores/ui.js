import { defineStore } from 'pinia'

export const useUiStore = defineStore('ui', {
  state: () => ({
    highContrast: localStorage.getItem('sm_high_contrast') === 'true',
  }),
  actions: {
    // 설정의 고대비를 웹 화면에도 맞춘다 (<html data-contrast="high">)
    setHighContrast(value) {
      this.highContrast = Boolean(value)
      localStorage.setItem('sm_high_contrast', String(this.highContrast))
      document.documentElement.dataset.contrast = this.highContrast ? 'high' : 'normal'
    },
    initialize() {
      localStorage.removeItem('sm_font_scale')
      document.documentElement.dataset.contrast = this.highContrast ? 'high' : 'normal'
    },
  },
})
