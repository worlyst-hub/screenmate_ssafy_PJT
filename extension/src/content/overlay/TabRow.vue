<script setup>
defineProps({ tabs: Array })
defineEmits(['open'])
</script>
<template>
  <div class="sm-tabs" aria-label="사이트 분류">
    <button v-for="tab in tabs" :key="tab.id" type="button" :aria-pressed="tab.selected" :aria-label="`${tab.no}번 ${tab.label}`" @click="$emit('open', tab.id)">
      <span class="sm-action-no" aria-hidden="true">{{ tab.no }}</span><span v-if="tab.interested" aria-label="관심 탭">★</span>{{ tab.label }}
    </button>
  </div>
</template>
