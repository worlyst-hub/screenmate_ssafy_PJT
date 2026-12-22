<script setup>
defineProps({
  siteName: { type: String, required: true },
  siteAddress: { type: String, default: '' },
  scale: { type: Number, required: true },
})
defineEmits(['resize', 'refresh', 'read', 'close'])
</script>

<template>
  <header class="sm-topbar">
    <div class="sm-brand">
      <h1>ScreenMate</h1>
      <span class="sm-site-name">{{ siteAddress || siteName }}</span>
    </div>
    <div class="sm-toolbar" aria-label="쉬운 화면 도구">
      <button type="button" aria-label="글자 줄이기" :disabled="scale <= 1" @click="$emit('resize', -0.1)">
        가−
      </button>
      <button type="button" aria-label="글자 키우기" :disabled="scale >= 2" @click="$emit('resize', 0.1)">
        가+
      </button>
      <button type="button" aria-label="새로 고침" @click="$emit('refresh')">새로 고침</button>
      <button type="button" aria-label="페이지 읽어 주기" @click="$emit('read')">
        읽어 주기
      </button>
      <button type="button" aria-label="원래 화면으로 돌아가기 Alt+S" @click="$emit('close')">
        원래 화면
      </button>
      <span class="sm-sr-only" role="status" aria-live="polite">글자 {{ Math.round(scale * 100) }}%</span>
    </div>
  </header>
</template>
