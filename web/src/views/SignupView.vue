<script setup>
import { reactive, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useAuthStore } from '../stores/auth.js'
import AccountPage from '../components/AccountPage.vue'
import FieldErrors from '../components/FieldErrors.vue'

const auth = useAuthStore(), route = useRoute(), router = useRouter()
const form = reactive({ username: '', password1: '', password2: '', email: '' })
const busy = ref(false), errors = ref({})
const fields = [
  { key: 'username', label: '아이디', type: 'text', autocomplete: 'username' },
  { key: 'password1', label: '비밀번호', type: 'password', autocomplete: 'new-password' },
  { key: 'password2', label: '비밀번호 확인', type: 'password', autocomplete: 'new-password' },
  { key: 'email', label: '이메일 (선택)', type: 'email', autocomplete: 'email' },
]
function translate(message) {
  if (/username.*already exists/i.test(message)) return '이미 쓰고 있는 아이디예요. 다른 아이디를 골라 주세요.'
  if (/password.*too short/i.test(message)) return '비밀번호가 너무 짧아요. 8자 이상으로 써 주세요.'
  if (/password.*too common/i.test(message)) return '너무 흔한 비밀번호예요. 다른 비밀번호를 써 주세요.'
  if (/password.*entirely numeric/i.test(message)) return '비밀번호에 숫자 외에 글자도 넣어 주세요.'
  // 서버 언어가 한국어(ko-kr)라 Django 기본 한국어 메시지도 쉬운 말로 바꾼다
  if (/이미 (존재|사용)/.test(message)) return '이미 쓰고 있는 아이디예요. 다른 아이디를 골라 주세요.'
  if (/너무 짧습니다/.test(message)) return '비밀번호가 너무 짧아요. 8자 이상으로 써 주세요.'
  if (/너무 흔히/.test(message)) return '너무 흔한 비밀번호예요. 다른 비밀번호를 써 주세요.'
  if (/전부 숫자/.test(message)) return '비밀번호에 숫자 외에 글자도 넣어 주세요.'
  return message
}
async function signup() {
  if (busy.value) return
  errors.value = {}
  if (form.password1 !== form.password2) {
    errors.value.password2 = ['두 비밀번호가 달라요. 다시 확인해 주세요.']
    return
  }
  busy.value = true
  try {
    // 이메일은 선택이라 비어 있으면 보내지 않는다 (빈 문자열은 서버가 오류로 봄)
    const { email, ...rest } = form
    await auth.signup(email.trim() ? { ...rest, email: email.trim() } : rest)
    form.password1 = form.password2 = ''
    await router.replace({ name: 'settings', query: { welcome: '1' } })
  } catch (cause) {
    if (cause.response?.status === 400 && typeof cause.response.data === 'object') {
      for (const key of [...fields.map((field) => field.key), 'non_field_errors']) {
        const value = cause.response.data[key]
        if (value) errors.value[key] = (Array.isArray(value) ? value : [value]).map(translate)
      }
    }
    if (!Object.keys(errors.value).length) errors.value.non_field_errors = ['서버에 연결하지 못했어요. 잠시 뒤 다시 해 주세요']
  } finally { busy.value = false }
}
</script>

<template>
  <AccountPage>
    <h1>회원가입</h1><p>계정을 만들고 나에게 편한 화면을 골라 보세요.</p>
    <form class="account-form" :aria-busy="busy" @submit.prevent="signup">
      <fieldset :disabled="busy">
        <div v-for="field in fields" :key="field.key" class="mb-4">
          <label :for="'signup-' + field.key" class="form-label">{{ field.label }}</label>
          <input :id="'signup-' + field.key" v-model="form[field.key]" class="form-control" :type="field.type" :autocomplete="field.autocomplete" :required="field.key !== 'email'" :aria-invalid="Boolean(errors[field.key])" :aria-describedby="errors[field.key] ? 'error-' + field.key : undefined" />
          <FieldErrors :id="'error-' + field.key" :errors="errors[field.key]" />
        </div>
        <FieldErrors id="signup-errors" :errors="errors.non_field_errors" />
        <button class="btn btn-primary" aria-label="1 가입하기">1 ✎ {{ busy ? '가입하는 중…' : '가입하기' }}</button>
      </fieldset>
    </form>
    <RouterLink class="mt-3" :to="{ name: 'login', query: { next: route.query.next } }" aria-label="2 이미 계정이 있어요 로그인으로">2 → 이미 계정이 있어요</RouterLink>
  </AccountPage>
</template>
