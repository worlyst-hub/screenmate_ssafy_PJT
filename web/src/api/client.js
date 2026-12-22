import axios from 'axios'

const client = axios.create({ baseURL: import.meta.env.VITE_API_BASE_URL || 'http://127.0.0.1:8000/api' })

client.interceptors.request.use((config) => {
  const token = localStorage.getItem('sm_token')
  if (token) config.headers.Authorization = `Token ${token}`
  return config
})

client.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.status === 401) {
      localStorage.removeItem('sm_token')
      if (window.location.pathname !== '/login') {
        const next = window.location.pathname + window.location.search + window.location.hash
        window.location.assign(`/login?next=${encodeURIComponent(next)}`)
      }
    }
    return Promise.reject(error)
  },
)

export default client
