<script setup>
defineProps({ widget: Object })
defineEmits(['open'])
</script>
<template>
  <section class="sm-widget sm-account" aria-label="내 계정">
    <h2 class="sm-sr-only">내 계정</h2>
    <div class="sm-account-actions">
      <button v-for="(action, index) in widget.accounts" :key="action.id" type="button"
        :class="index === 0 ? 'sm-account-primary' : 'sm-account-secondary'"
        :aria-label="`${action.no}번 ${action.label}`" @click="$emit('open', action.id)">
        <span class="sm-action-no" aria-hidden="true">{{ action.no }}</span>
        <span>{{ action.label }}</span>
      </button>
    </div>
  </section>
</template>
