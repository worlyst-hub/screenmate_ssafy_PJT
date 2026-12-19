<script setup>
import ActionGrid from './ActionGrid.vue'
defineProps({ widget: Object })
defineEmits(['open'])
</script>
<template><section class="sm-widget"><h2>내 계정</h2><ActionGrid :actions="widget.accounts" @open="$emit('open', $event)" /></section></template>
