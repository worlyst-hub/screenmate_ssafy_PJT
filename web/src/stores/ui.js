import { defineStore } from 'pinia'
import { getSettings } from '../api/community.js'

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
    // 고대비는 계정 설정을 따른다. 로그인·새로고침 때 서버 값으로 맞춘다.
    async syncFromServer() {
      try {
        const { data } = await getSettings()
        this.setHighContrast(data.high_contrast)
      } catch {
        // 서버에 못 닿으면 마지막 값을 그대로 둔다.
      }
    },
    initialize() {
      localStorage.removeItem('sm_font_scale')
      document.documentElement.dataset.contrast = this.highContrast ? 'high' : 'normal'
    },
  },
})
