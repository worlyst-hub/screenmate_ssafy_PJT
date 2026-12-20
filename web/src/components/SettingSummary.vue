<script setup>
import { computed } from 'vue'
import { settingLabels, settingValue } from '../api/community.js'
const props = defineProps({ settings: { type: Object, default: null }, detailed: Boolean })
const summary = computed(() => ['font_scale', 'high_contrast', 'tts_rate', 'menu_side']
  .filter((key) => props.settings && key in props.settings)
  .map((key) => `${settingLabels[key]} ${settingValue(key, props.settings[key])}`))
const rows = computed(() => Object.entries(settingLabels).filter(([key]) => key !== 'default_mode' && key in (props.settings ?? {})))
</script>

<template>
  <div v-if="settings">
    <dl v-if="detailed" class="setting-details">
      <div v-for="[key, label] in rows" :key="key"><dt>{{ label }}</dt><dd>{{ settingValue(key, settings[key]) }}</dd></div>
    </dl>
    <div v-else class="setting-chips"><span v-for="item in summary" :key="item" class="setting-chip">{{ item }}</span></div>
  </div>
</template>

<style scoped>
.setting-details { margin: 0; }
.setting-details > div { display: flex; flex-wrap: wrap; justify-content: space-between; gap: .5rem 1rem; padding: .8rem 0; border-bottom: 1px solid var(--sm-line); }
.setting-details > div:last-child { border-bottom: 0; }
dd { margin: 0; overflow-wrap: anywhere; }
</style>
