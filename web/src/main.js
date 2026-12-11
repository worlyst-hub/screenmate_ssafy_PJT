import { createApp } from 'vue'
import { createPinia } from 'pinia'
import App from './App.vue'
import router from './router/index.js'
import 'bootstrap/dist/css/bootstrap.min.css'
import './assets/base.css'
import { useUiStore } from './stores/ui.js'

const app = createApp(App)
const pinia = createPinia()
app.use(pinia)
useUiStore(pinia).initialize()
app.use(router).mount('#app')
