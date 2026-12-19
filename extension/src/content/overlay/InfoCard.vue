<script setup>
import SiteIcon from './SiteIcon.vue'
defineProps({ info: Object })
</script>
<template>
  <section class="sm-info-card" :aria-label="info.title">
    <h3><SiteIcon :icon="info.icon" />{{ info.title }}</h3>
    <table v-if="info.rows?.length"><tbody><tr v-for="(row, index) in info.rows" :key="index"><td v-for="(cell, col) in row" :key="col">{{ cell }}</td></tr></tbody></table>
    <p v-for="(line, index) in (info.rows?.length ? [] : info.lines)" :key="index">{{ line }}</p>
  </section>
</template>
