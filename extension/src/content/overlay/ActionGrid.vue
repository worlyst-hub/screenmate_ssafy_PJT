<script setup>
import { spokenLabel, typeMark } from '../view/easyView.js'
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
      :aria-label="`${action.no}번 ${spokenLabel(action, action.label)}`"
      @click="$emit('open', action.id)"
    >
      <span class="sm-action-no" aria-hidden="true">{{ action.no }}</span>
      <SiteIcon :icon="action.icon" />
      <span class="sm-action-label"><span v-if="typeMark(action)" class="sm-type">{{ typeMark(action) }} </span>{{ action.label }}<span v-if="action.duration || action.price" class="sm-type-extra"> {{ action.duration || `${action.price}원` }}</span></span>
    </button>
  </div>
</template>
