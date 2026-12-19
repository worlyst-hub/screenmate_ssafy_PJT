<script setup>
import { ref, watch } from 'vue'
const props = defineProps({ icon: Object })
const failed = ref(false)
watch(() => props.icon?.src, () => { failed.value = false })
</script>
<template>
  <span v-if="icon && !failed" class="sm-icon" aria-hidden="true">
    <span v-if="icon.type === 'sprite'" class="sm-sprite-clip">
      <span :style="{ display: 'block', width: `${icon.width}px`, height: `${icon.height}px`, backgroundImage: `url(${JSON.stringify(icon.src)})`, backgroundPosition: icon.position, backgroundSize: icon.size, transformOrigin: 'top left', transform: `scale(${36 / Math.max(icon.width, icon.height)})` }"></span>
      <img class="sm-sr-only" :src="icon.src" alt="" @error="failed = true">
    </span>
    <img v-else :src="icon.src" alt="" @error="failed = true">
  </span>
</template>
