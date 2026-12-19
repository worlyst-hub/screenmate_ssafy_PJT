<script setup>
defineProps({ summary: { type: Object, required: true } })
defineEmits(['read'])
</script>

<template>
  <section class="sm-summary-card" aria-label="한눈에 보기">
    <div class="sm-summary-heading">
      <h2>한눈에 보기{{ summary.source === 'ai' ? ' (AI 요약)' : '' }}</h2>
      <button type="button" class="sm-read" aria-label="한눈에 보기 읽어 주기" @click="$emit('read')">
        <span aria-hidden="true">▶</span> 읽어 주기
      </button>
    </div>
    <p>{{ summary.text }}</p>
  </section>
</template>
