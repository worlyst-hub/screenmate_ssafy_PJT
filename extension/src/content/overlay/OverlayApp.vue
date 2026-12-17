<template>
  <h1>ScreenMate 쉬운 화면 (준비 중)</h1>
  <button type="button" aria-label="1번 ScreenMate 쉬운 화면 끄기" @click="onClose">
    1 · ✕ 끄기
  </button>
</template>

<script setup>
defineProps({
  onClose: { type: Function, required: true },
})
</script>
