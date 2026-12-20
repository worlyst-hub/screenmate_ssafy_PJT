<script setup>
import { ref, onMounted, onBeforeUnmount } from 'vue'
defineProps({ message: { type: String, required: true } })
defineEmits(['accept', 'cancel'])
const cancel = ref(null)
let previousFocus
onMounted(() => {
  previousFocus = cancel.value.getRootNode().activeElement
  cancel.value.focus()
})
onBeforeUnmount(() => previousFocus?.isConnected && previousFocus.focus())
</script>

<template>
  <section class="sm-confirm" role="alertdialog" aria-label="버튼 실행 확인" aria-describedby="sm-confirm-message" @keydown.esc.prevent="$emit('cancel')">
    <p id="sm-confirm-message">{{ message }}</p>
    <div>
      <button type="button" aria-label="확인 1번 예, 누를게요" @click="$emit('accept')"><span class="sm-action-no" aria-hidden="true">1</span> ✓ 예, 누를게요</button>
      <button ref="cancel" type="button" aria-label="확인 2번 아니요" @click="$emit('cancel')"><span class="sm-action-no" aria-hidden="true">2</span> ✕ 아니요</button>
    </div>
  </section>
</template>
