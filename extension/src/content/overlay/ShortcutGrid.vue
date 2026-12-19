<script setup>
import ActionGrid from './ActionGrid.vue'
defineProps({ actions: Array })
defineEmits(['open'])
</script>
<template><ActionGrid class="sm-shortcuts" :actions="actions" @open="$emit('open', $event)" /></template>
