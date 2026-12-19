<script setup>
import { ref, watch } from 'vue'

const props = defineProps({ search: { type: Object, required: true } })
const emit = defineEmits(['command'])
const query = ref('')

watch(() => props.search.id, () => {
  query.value = ''
})

function submit() {
  if (!query.value.trim()) return
  emit('command', { action: 'SEARCH', input: props.search.id, query: query.value })
}
</script>

<template>
  <form class="sm-search" role="search" aria-label="페이지 검색" @submit.prevent="submit">
    <input
      v-model="query"
      type="search"
      :placeholder="search.label"
      :aria-label="search.label"
      autocomplete="off"
    >
    <button
      type="submit"
      class="sm-action"
      :aria-label="search.submitNo ? `${search.submitNo}번 검색` : '검색'"
    >
      <span v-if="search.submitNo" class="sm-action-no" aria-hidden="true">{{ search.submitNo }}</span>
      <span>검색</span>
    </button>
  </form>
</template>
