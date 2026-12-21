import { defineStore } from 'pinia'
import client from '../api/client.js'
import { connectExtension, disconnectExtension } from '../extension.js'
import { useUiStore } from './ui.js'

export const useAuthStore = defineStore('auth', {
  state: () => ({ token: localStorage.getItem('sm_token') }),
  getters: { isLoggedIn: (state) => Boolean(state.token) },
  actions: {
    setToken(token) {
      this.token = token
      if (token) localStorage.setItem('sm_token', token)
      else localStorage.removeItem('sm_token')
    },
    async login(username, password) {
      const { data } = await client.post('/auth/login/', { username, password })
      this.setToken(data.key)
      void connectExtension(data.key)
      void useUiStore().syncFromServer()
      return data
    },
    async logout() {
      try {
        await client.post('/auth/logout/')
      } finally {
        this.setToken(null)
        void disconnectExtension()
        useUiStore().setHighContrast(false)
      }
    },
    async signup(payload) {
      const { data } = await client.post('/auth/registration/', payload)
      this.setToken(data.key)
      void connectExtension(data.key)
      void useUiStore().syncFromServer()
      return data
    },
  },
})
