<script setup>
import { useRouter } from 'vue-router'
import { useAuthStore } from '../stores/auth.js'
import { useUiStore } from '../stores/ui.js'
import LoginPopover from './LoginPopover.vue'

const router = useRouter()
const auth = useAuthStore()
const ui = useUiStore()

async function logout() {
  try {
    await auth.logout()
  } catch {
    // 서버 요청이 실패해도 로컬 토큰은 지워진다.
  }
  await router.push('/')
}
</script>

<template>
  <header class="site-header">
    <div class="container header-inner">
      <RouterLink class="brand" to="/" aria-label="ScreenMate 홈"><span class="brand-badge" aria-hidden="true">S</span>ScreenMate</RouterLink>
      <nav aria-label="주 메뉴" class="header-links">
        <RouterLink to="/install" aria-label="1 설치">1 ↓ 설치</RouterLink>
        <RouterLink to="/#guide" aria-label="2 사용 안내">2 ⓘ 사용 안내</RouterLink>
        <RouterLink to="/community" aria-label="3 설정 나눔">3 ♡ 설정 나눔</RouterLink>
        <RouterLink to="/words" aria-label="4 쉬운 말 풀이">4 쉬운 말 풀이</RouterLink>
        <RouterLink to="/remote" aria-label="5 휴대폰 연결">5 휴대폰 연결</RouterLink>
      </nav>
      <div class="header-actions">
        <template v-if="auth.isLoggedIn">
          <RouterLink to="/settings" aria-label="4 내 설정">4 ⚙ 내 설정</RouterLink>
          <button type="button" aria-label="5 로그아웃" @click="logout">5 ↪ 로그아웃</button>
        </template>
        <LoginPopover v-else />
        <div class="font-actions">
          <button type="button" aria-label="6 글자 작게" :disabled="ui.fontScale <= 1" @click="ui.setFontScale(ui.fontScale - 0.1)">6 가−</button>
          <button type="button" aria-label="7 글자 크게" :disabled="ui.fontScale >= 2" @click="ui.setFontScale(ui.fontScale + 0.1)">7 가+</button>
        </div>
      </div>
    </div>
  </header>
</template>
