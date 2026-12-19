<script setup>
defineProps({ inputs: { type: Array, required: true } })
</script>

<template>
  <section class="sm-section" aria-label="입력칸 안내">
    <h2>입력칸 안내</h2>
    <div v-for="input in inputs" :key="input.id" class="sm-input-card">
      <h3><span aria-hidden="true">{{ input.locked ? '🔒' : '✎' }}</span> {{ input.label || '입력칸' }}</h3>
      <p>{{ input.note }}</p>
      <p v-if="input.kind === 'search' && input.submitNo">검색 버튼은 {{ input.submitNo }}번이에요.</p>
    </div>
  </section>
</template>
