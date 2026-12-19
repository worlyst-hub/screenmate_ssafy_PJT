<script setup>
defineProps({ card: Object })
defineEmits(['select'])
</script>
<template>
  <button type="button" class="sm-category" :aria-label="`${card.no}번 ${card.title} ${card.count}개`" @click="$emit('select', card.key)">
    <span class="sm-category-band"><span class="sm-action-no" aria-hidden="true">{{ card.no }}</span></span>
    <span class="sm-category-text"><span class="sm-category-heading"><strong>{{ card.title }}</strong><span>{{ card.count }}개</span></span><span class="sm-preview">{{ card.preview }}</span></span>
    <span aria-hidden="true">▶</span>
  </button>
</template>
