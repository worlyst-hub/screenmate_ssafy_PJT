<script setup>
import { useRouter } from 'vue-router'
import { useAuthStore } from '../stores/auth.js'
import { useUiStore } from '../stores/ui.js'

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
      <RouterLink class="brand" to="/" aria-label="ScreenMate 홈">ScreenMate</RouterLink>
      <nav aria-label="주 메뉴" class="header-links">
        <RouterLink to="/">홈</RouterLink>
        <RouterLink to="/install">설치 안내</RouterLink>
        <RouterLink to="/community">설정 나눔</RouterLink>
      </nav>
      <div class="header-actions">
        <button type="button" aria-label="글자 작게" @click="ui.setFontScale(ui.fontScale - 0.1)">가−</button>
        <button type="button" aria-label="글자 크게" @click="ui.setFontScale(ui.fontScale + 0.1)">가+</button>
        <template v-if="auth.isLoggedIn">
          <RouterLink to="/settings" aria-label="내 설정">내 설정</RouterLink>
          <button type="button" aria-label="로그아웃" @click="logout">로그아웃</button>
        </template>
        <RouterLink v-else to="/login" aria-label="로그인">로그인</RouterLink>
      </div>
    </div>
  </header>
</template>
