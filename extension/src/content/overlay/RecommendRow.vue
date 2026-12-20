<script setup>
import { computed, watch, onBeforeUnmount } from 'vue'
import { recommendationItems, numberRecommendations, recommendedCommand, setRecommendationNumbers } from '../recommend.js'

const props = defineProps({ numbers: { type: Array, default: () => [] } })
defineEmits(['command'])
const items = computed(() => numberRecommendations(recommendationItems.value, props.numbers))
watch(items, setRecommendationNumbers, { immediate: true, flush: 'sync' })
onBeforeUnmount(() => setRecommendationNumbers([]))
</script>

<template>
  <section v-if="items.length" class="sm-section sm-recommend" aria-label="많이 쓰는 기능">
    <h2>★ 많이 쓰는 기능</h2>
    <div class="sm-recommend-grid">
      <button v-for="item in items" :key="item.id" type="button" class="sm-recommend-action"
        :title="item.reason" :aria-label="`${item.no}번 ${item.label}, ${item.reason}`" @click="$emit('command', recommendedCommand(item.id))">
        <span class="sm-recommend-title"><span class="sm-action-no">{{ item.no }}</span><span aria-hidden="true">★</span><strong>{{ item.label }}</strong></span>
        <span class="sm-recommend-reason sm-sr-only">{{ item.reason }}</span>
      </button>
    </div>
  </section>
</template>
