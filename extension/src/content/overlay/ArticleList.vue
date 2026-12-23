<script setup>
import { spokenLabel, typeMark } from '../view/easyView.js'
defineProps({ actions: { type: Array, required: true } })
defineEmits(['open', 'read'])
</script>

<template>
  <div class="sm-article-list">
    <div v-for="action in actions" :key="action.id" class="sm-article-card">
      <button
        type="button"
        class="sm-action sm-article-open"
        :aria-label="`${action.no}번 ${spokenLabel(action, action.label)}`"
        @click="$emit('open', action.id)"
      >
        <span class="sm-action-no" aria-hidden="true">{{ action.no }}</span>
        <span class="sm-action-label"><span v-if="typeMark(action)" class="sm-type">{{ typeMark(action) }} </span>{{ action.label }}<span v-if="action.duration || action.price" class="sm-type-extra"> {{ action.duration || `${action.price}원` }}</span></span>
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
