<script setup>
import { ref } from 'vue'
import client from '../api/client.js'
import ConfirmDialog from './ConfirmDialog.vue'

const labels = { SEARCH: '검색', OPEN: '선택', BACK: '뒤로 가기', SCROLL: '스크롤',
  ZOOM: '글자 크기', SUMMARIZE: '요약', MODE: '화면 전환', HELP: '도움말', READ: '읽기' }
const entries = ref([])
const busy = ref(false)
const confirm = ref(false)
const status = ref('')
async function update(clear = false) {
  if (busy.value) return
  busy.value = true
  try {
    const path = '/users/me/voice-commands/'
    if (clear) {
      await client.delete(path)
      entries.value = []
      status.value = '명령 기록을 지웠어요.'
    } else {
      entries.value = (await client.get(path)).data
      status.value = entries.value.length ? '' : '기록이 없어요.'
    }
  } catch {
    status.value = '기록을 처리하지 못했어요.'
  } finally {
    busy.value = false
    confirm.value = false
  }
}
</script>

<template>
  <section>
    <h2>화면 명령 기록</h2>
    <p>최근 요청하거나 해석한 명령 20개예요. 실행을 취소한 명령도 포함될 수 있어요. 검색어와 녹음은 이 기록에 저장하지 않아요.</p>
    <button type="button" class="btn btn-outline-dark" :disabled="busy" @click="update()">명령 기록 보기</button>
    <button type="button" class="btn btn-outline-dark" :disabled="busy" @click="confirm = true">명령 기록 전체 삭제</button>
    <p role="status">{{ status }}</p>
    <ol><li v-for="entry in entries" :key="entry.id">{{ labels[entry.action] }} · {{ new Date(entry.created_at).toLocaleString('ko-KR') }}</li></ol>
    <ConfirmDialog :open="confirm" :busy="busy" title="내 화면 명령 기록을 모두 지울까요?" @cancel="confirm = false" @confirm="update(true)">
      지운 기록은 되돌릴 수 없어요.
    </ConfirmDialog>
  </section>
</template>
