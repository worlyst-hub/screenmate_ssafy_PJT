<script setup>
import { ref } from 'vue'
import client from '../api/client.js'
import ConfirmDialog from './ConfirmDialog.vue'

const items = ref([])
const busy = ref(false)
const confirm = ref(false)
const message = ref('')
async function update(clear = false) {
  if (busy.value) return
  busy.value = true
  try {
    const path = '/users/me/phone-history/'
    if (clear) {
      await client.delete(path)
      items.value = []
      message.value = '기록을 모두 지웠어요.'
    } else {
      items.value = (await client.get(path)).data
      message.value = items.value.length ? '' : '아직 받은 문장이 없어요.'
    }
  } catch {
    message.value = '기록을 처리하지 못했어요. 다시 시도해 주세요.'
  } finally {
    busy.value = false
    confirm.value = false
  }
}
</script>
<template>
  <h2>휴대폰으로 보낸 문장</h2>
  <p>녹음과 키보드로 전송한 문장 중 최근 20개를 볼 수 있어요.</p>
  <button type="button" class="btn btn-outline-dark" :disabled="busy" @click="update()">기록 보기</button>
  <button type="button" class="btn btn-outline-dark" :disabled="busy" @click="confirm = true">전체 삭제</button>
  <p role="status">{{ message }}</p>
  <ol><li v-for="item in items" :key="item.id">{{ item.text }} · {{ new Date(item.created_at).toLocaleString('ko-KR') }}</li></ol>
  <ConfirmDialog :open="confirm" :busy="busy" title="휴대폰 문장을 모두 삭제할까요?" @cancel="confirm = false" @confirm="update(true)">
    연결 중에 보낸 문장을 포함해 내 기록 전체가 지워져요. 되돌릴 수 없어요.
  </ConfirmDialog>
</template>
