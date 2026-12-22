<script setup>
import { ref } from 'vue'
import client from '../api/client.js'

const text = ref('')
const busy = ref(false)
const message = ref('')
async function explain(ai = false) {
  if (!text.value.trim() || busy.value) return
  busy.value = true
  message.value = ai ? '쉬운 문장으로 바꾸고 있어요.' : '사전에서 찾고 있어요.'
  try {
    const { data } = await client.post(ai ? '/rewrites/' : '/simplify/', { text: text.value })
    message.value = ai || data.matches.length ? data.text : '사전에 등록된 표현을 찾지 못했어요.'
  } catch (error) {
    message.value = error.response?.data?.detail || '풀이를 불러오지 못했어요. 잠시 후 다시 시도해 주세요.'
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <section class="words">
    <h1>쉬운 말 풀이</h1>
    <p>국립국어원 사전 자료에서 찾은 쉬운 표현을 원래 단어 옆에 표시해요.</p>
    <form @submit.prevent="explain()">
      <label for="words-text">궁금한 글을 붙여 넣으세요. 최대 5,000자까지 가능해요.</label>
      <textarea id="words-text" v-model="text" rows="5" maxlength="5000" :readonly="busy"
        placeholder="예시) 가드닝을 배워요." @input="message = ''" />
      <button :disabled="busy || !text.trim()">무료 단어 풀이</button>
      <p>AI로 바꾸면 입력한 글을 GMS로 보내고 크레딧을 사용해요. 개인정보는 빼고, 결과의 금액과 조건을 원문과 비교하세요.</p>
      <button type="button" :disabled="busy || !text.trim() || text.length > 2000" @click="explain(true)">AI로 문장 바꾸기 (2,000자 이내)</button>
    </form>
    <p role="status">{{ message }}</p>
  </section>
</template>

<style scoped>
.words { max-width: 42rem; margin: 2rem auto; font-size: max(20px, 1rem); line-height: 1.65; }
form { display: grid; gap: .75rem; }
textarea, button { font: inherit; border-radius: .6rem; padding: .75rem; }
textarea { width: 100%; min-width: 0; box-sizing: border-box; border: 2px solid currentColor; }
button { background: #075843; color: white; border: none; min-height: 48px; }
button:disabled { background: #536462; }
[role=status] { white-space: pre-wrap; overflow-wrap: anywhere; }
</style>
