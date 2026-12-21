<script setup>
import { reactive } from 'vue'
const failed = reactive(new Set())
defineProps({ actions: { type: Array, required: true } })
defineEmits(['open', 'read'])
</script>

<template>
  <div class="sm-article-list">
    <div v-for="action in actions" :key="action.id" class="sm-article-card">
      <button
        type="button"
        class="sm-action sm-article-open"
        :aria-label="`${action.no}번 ${action.label}`"
        @click="$emit('open', action.id)"
      >
        <span class="sm-action-no" aria-hidden="true">{{ action.no }}</span>
        <span v-if="action.image" class="sm-widget-photo" aria-hidden="true"><img v-if="!failed.has(action.image)" :src="action.image" alt="" loading="lazy" referrerpolicy="no-referrer" @error="failed.add(action.image)"></span>
        <span class="sm-action-label">{{ action.label }}<span v-if="action.source" class="sm-widget-source"> · {{ action.source }}</span></span>
      </button>
      <button
        type="button"
        class="sm-read sm-article-read"
        :aria-label="`${action.label} 읽어 주기`"
        @click="$emit('read', action.id)"
      >
        <span aria-hidden="true">▶</span> 읽어 주기
      </button>
    </div>
  </div>
</template>
