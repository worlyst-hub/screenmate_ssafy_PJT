import { createApp } from 'vue'
import { createPinia } from 'pinia'
import App from './App.vue'
import router from './router/index.js'
import 'bootstrap/dist/css/bootstrap.min.css'
import 'pretendard/dist/web/variable/pretendardvariable-dynamic-subset.css'
import './assets/base.css'
import { useUiStore } from './stores/ui.js'
import { useAuthStore } from './stores/auth.js'
import { connectExtension } from './extension.js'

const app = createApp(App)
const pinia = createPinia()
app.use(pinia)
useUiStore(pinia).initialize()
const auth = useAuthStore(pinia)
if (auth.isLoggedIn) {
  void connectExtension(auth.token)
  void useUiStore(pinia).syncFromServer()
}
app.use(router).mount('#app')
