<script setup>
import { computed, onMounted, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useAuthStore } from '../stores/auth.js'
import { notifySettingsUpdated } from '../extension.js'
import AccountPage from '../components/AccountPage.vue'

const props = defineProps({ embedded: Boolean })
const emit = defineEmits(['logged-in', 'ready'])
onMounted(() => emit('ready'))
const auth = useAuthStore(), route = useRoute(), router = useRouter()
const username = ref(''), password = ref(''), visible = ref(false), busy = ref(false), error = ref('')
const nextPath = computed(() => {
  if (props.embedded && route.name !== 'login') return route.fullPath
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
    emit('logged-in')
    await router.replace(nextPath.value)
  } catch (cause) {
    error.value = [400, 401].includes(cause.response?.status)
      ? '아이디나 비밀번호가 맞지 않아요'
      : '서버에 연결하지 못했어요. 잠시 뒤 다시 해 주세요'
  } finally { busy.value = false }
}
</script>

<template>
  <AccountPage :class="embedded ? 'embedded-login' : 'card account-card'">
    <component :is="embedded ? 'h2' : 'h1'">로그인</component>
    <p>내 설정을 저장하고 다른 사람과 나눠 보세요.</p>
    <form class="account-form" :aria-busy="busy" @submit.prevent="login">
      <fieldset :disabled="busy">
        <div class="mb-4"><label :for="embedded ? 'popover-username' : 'login-username'" class="form-label">아이디</label><input :id="embedded ? 'popover-username' : 'login-username'" v-model="username" class="form-control" autocomplete="username" required /></div>
        <div class="mb-4">
          <label :for="embedded ? 'popover-password' : 'login-password'" class="form-label">비밀번호</label>
          <input :id="embedded ? 'popover-password' : 'login-password'" v-model="password" class="form-control" :type="visible ? 'text' : 'password'" autocomplete="current-password" required />
          <button type="button" class="btn btn-outline-dark mt-2" :aria-pressed="visible" aria-label="3 비밀번호 보기" @click="visible = !visible">3 👁 {{ visible ? '비밀번호 숨기기' : '비밀번호 보기' }}</button>
        </div>
        <p v-if="error" class="field-errors" role="alert">{{ error }}</p>
        <button class="btn btn-primary w-100" aria-label="1 로그인">1 → {{ busy ? '들어가는 중…' : '로그인' }}</button>
      </fieldset>
    </form>
    <div class="account-divider"><p>처음이신가요?</p><RouterLink class="btn btn-outline-dark w-100" :to="{ name: 'signup', query: { next: nextPath } }" aria-label="2 회원가입">2 ✎ 회원가입</RouterLink></div>
  </AccountPage>
</template>

<style scoped>
.embedded-login { width: 100%; }
</style>
