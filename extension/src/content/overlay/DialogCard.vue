<script setup>
import ActionGrid from './ActionGrid.vue'
import BlockList from './BlockList.vue'

defineProps({ dialog: { type: Object, required: true } })
defineEmits(['open'])
</script>

<template>
  <section class="sm-dialog-card" aria-label="사이트 안내 창">
    <h2>{{ dialog.title }}</h2>
    <BlockList :blocks="dialog.blocks" />
    <ActionGrid :actions="dialog.actions" @open="$emit('open', $event)" />
  </section>
</template>
