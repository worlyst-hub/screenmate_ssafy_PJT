<script setup>
// compact: 이름과 개수만 보여 준다(더 보기). 긴 기사 제목이 카테고리 이름을 가리지 않게 한다.
defineProps({ card: Object, compact: Boolean })
defineEmits(['select'])
</script>
<template>
  <button type="button" class="sm-category" :class="{ 'sm-category-compact': compact }" :aria-label="`${card.no}번 ${card.title} ${card.count}개`" @click="$emit('select', card.key)">
    <span class="sm-category-band"><span class="sm-action-no" aria-hidden="true">{{ card.no }}</span></span>
    <span class="sm-category-text"><span class="sm-category-heading"><strong>{{ card.title }}</strong><span>{{ card.count }}개</span></span><span v-if="!compact" class="sm-preview">{{ card.preview }}</span></span>
    <span aria-hidden="true">▶</span>
  </button>
</template>
