<script setup>
import CategoryCard from './CategoryCard.vue'
import InfoCard from './InfoCard.vue'
import StockWidget from './StockWidget.vue'
defineProps({ others: Object, hidden: String })
defineEmits(['toggle', 'select'])
</script>
<template>
  <section class="sm-widget sm-others">
    <button type="button" :aria-label="`${others.no}번 ${others.label || '더 보기'}`" :aria-expanded="others.expanded" @click="$emit('toggle')"><span class="sm-action-no" aria-hidden="true">{{ others.no }}</span> {{ others.label || '더 보기' }} {{ others.expanded ? '▲' : '▼' }}</button>
    <p class="sm-others-labels">{{ others.labels.join(' · ') }}</p>
    <div v-if="others.expanded" class="sm-category-grid">
      <CategoryCard v-for="card in others.cards" :key="card.key" :card="card" compact @select="$emit('select', $event)" />
      <template v-for="info in others.info" :key="info.key"><StockWidget v-if="info.kind === 'stock'" :widget="info" /><InfoCard v-else :info="{ title: info.title, lines: [info.text] }" /></template>
    </div>
  </section>
  <slot />
  <p v-if="hidden" class="sm-others-hidden">{{ hidden }}</p>
</template>
