<script setup>
import SiteIcon from './SiteIcon.vue'
defineProps({ actions: { type: Array, required: true } })
defineEmits(['open'])
</script>

<template>
  <div class="sm-action-grid">
    <button
      v-for="action in actions"
      :key="action.id"
      type="button"
      class="sm-action"
      :aria-label="`${action.no}번 ${action.label}`"
      @click="$emit('open', action.id)"
    >
      <span class="sm-action-no" aria-hidden="true">{{ action.no }}</span>
      <SiteIcon :icon="action.icon" />
      <span class="sm-action-label">{{ action.label }}</span>
    </button>
  </div>
</template>
