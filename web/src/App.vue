<script setup>
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import AppHeader from './components/AppHeader.vue'
import AppFooter from './components/AppFooter.vue'

const route = useRoute()
const bare = computed(() => route.meta.bare === true)
</script>

<template>
  <div class="app-shell">
    <AppHeader v-if="!bare" />
    <main id="main-content" :class="{ container: !bare }">
      <RouterView :key="route.name === 'remote' ? route.path : undefined" />
    </main>
    <AppFooter v-if="!bare" />
  </div>
</template>
