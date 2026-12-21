<script setup>
import { useRouter } from 'vue-router'
import { useAuthStore } from '../stores/auth.js'
import LoginPopover from './LoginPopover.vue'

const router = useRouter()
const auth = useAuthStore()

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
        <RouterLink to="/install" aria-label="설치">설치</RouterLink>
        <RouterLink to="/#guide" aria-label="사용 안내">사용 안내</RouterLink>
        <RouterLink to="/community" aria-label="설정 나눔">설정 나눔</RouterLink>
        <RouterLink to="/words">쉬운 말 풀이</RouterLink>
        <RouterLink to="/remote">휴대폰 연결</RouterLink>
      </nav>
      <div class="header-actions">
        <template v-if="auth.isLoggedIn">
          <RouterLink to="/settings" aria-label="내 설정">내 설정</RouterLink>
          <button type="button" aria-label="로그아웃" @click="logout">로그아웃</button>
        </template>
        <LoginPopover v-else />
      </div>
    </div>
  </header>
</template>
