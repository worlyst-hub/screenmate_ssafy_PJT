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
  const text = query.value.trim()
  query.value = ''
  emit('command', { action: 'SEARCH', input: props.search.id, query: text })
}
</script>

<template>
  <form class="sm-page-search" role="search" aria-label="페이지 검색" @submit.prevent="submit">
    <span v-if="search.submitNo" class="sm-action-no" aria-hidden="true">{{ search.submitNo }}</span>
    <input
      v-model="query"
      type="search"
      placeholder="검색어를 말하거나 입력하세요"
      :aria-label="search.label"
      autocomplete="off"
    >
    <button
      type="submit"
      class="sm-action"
      :aria-label="search.submitNo ? `${search.submitNo}번 검색` : '검색'"
    >
      <span class="sm-page-search-icon" aria-hidden="true">🔍</span><span class="sm-page-search-label">검색</span>
    </button>
  </form>
</template>
