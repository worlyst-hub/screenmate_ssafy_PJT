<script setup>
import { computed } from 'vue'
import { settingLabels, settingValue } from '../api/community.js'
const props = defineProps({ settings: { type: Object, default: null }, detailed: Boolean })
const summary = computed(() => ['font_scale', 'high_contrast', 'tts_rate', 'menu_side']
  .filter((key) => props.settings && key in props.settings)
  .map((key) => `${settingLabels[key]} ${settingValue(key, props.settings[key])}`).join(' · '))
</script>

<template>
  <div v-if="settings">
    <div v-if="detailed" class="table-responsive">
      <table class="table">
        <caption class="caption-top">첨부된 설정</caption>
        <thead><tr><th scope="col">항목</th><th scope="col">값</th></tr></thead>
        <tbody><tr v-for="(label, key) in settingLabels" :key="key"><th scope="row">{{ label }}</th><td>{{ settingValue(key, settings[key]) }}</td></tr></tbody>
      </table>
    </div>
    <p v-else class="mb-2">{{ summary }}</p>
  </div>
</template>
