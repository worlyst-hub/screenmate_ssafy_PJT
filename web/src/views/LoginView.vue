<script setup>
import { computed, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useAuthStore } from '../stores/auth.js'
import { notifySettingsUpdated } from '../extension.js'
import AccountPage from '../components/AccountPage.vue'

const auth = useAuthStore(), route = useRoute(), router = useRouter()
const username = ref(''), password = ref(''), visible = ref(false), busy = ref(false), error = ref('')
const nextPath = computed(() => {
  const value = route.query.next
  // 역슬래시와 제어 문자도 거부하여 같은 사이트의 경로만 허용한다.
  return typeof value === 'string' && value.startsWith('/') && !value.startsWith('//') && !/[\\\u0000-\u0020]/.test(value) ? value : '/'
})
if (auth.isLoggedIn) router.replace('/')
async function login() {
  if (busy.value) return
  busy.value = true
  error.value = ''
  try {
    await auth.login(username.value, password.value)
    password.value = ''
    notifySettingsUpdated()
    await router.replace(nextPath.value)
  } catch (cause) {
    error.value = [400, 401].includes(cause.response?.status)
      ? '아이디나 비밀번호가 맞지 않아요'
      : '서버에 연결하지 못했어요. 잠시 뒤 다시 해 주세요'
  } finally { busy.value = false }
}
</script>

<template>
  <AccountPage>
    <h1>들어가기 <span class="login-caption">로그인</span></h1>
    <p>내 설정을 저장하고 다른 사람과 나눠 보세요.</p>
    <form class="account-form" :aria-busy="busy" @submit.prevent="login">
      <fieldset :disabled="busy">
        <div class="mb-4"><label for="login-username" class="form-label">아이디</label><input id="login-username" v-model="username" class="form-control" autocomplete="username" required /></div>
        <div class="mb-4">
          <label for="login-password" class="form-label">비밀번호</label>
          <input id="login-password" v-model="password" class="form-control" :type="visible ? 'text' : 'password'" autocomplete="current-password" required />
          <button type="button" class="btn btn-outline-dark mt-2" :aria-pressed="visible" aria-label="3 비밀번호 보기" @click="visible = !visible">3 👁 {{ visible ? '비밀번호 숨기기' : '비밀번호 보기' }}</button>
        </div>
        <p v-if="error" class="field-errors" role="alert">{{ error }}</p>
        <button class="btn btn-primary" aria-label="1 들어가기 로그인">1 → {{ busy ? '들어가는 중…' : '들어가기' }}</button>
      </fieldset>
    </form>
    <RouterLink class="mt-3" :to="{ name: 'signup', query: { next: nextPath } }" aria-label="2 회원가입으로">2 ✎ 회원가입으로</RouterLink>
  </AccountPage>
</template>

<style scoped>
.login-caption { font-size: 1rem; }
</style>
