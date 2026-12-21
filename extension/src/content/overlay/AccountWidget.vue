<script setup>
defineProps({ widget: Object })
defineEmits(['open'])
</script>
<template>
  <section class="sm-widget sm-account" aria-labelledby="sm-account-title">
    <h2 id="sm-account-title">내 계정</h2>
    <p v-if="widget.note" class="sm-account-note">{{ widget.note }}</p>
    <div v-if="widget.accounts?.length" class="sm-account-actions">
      <button v-for="(action, index) in widget.accounts" :key="action.id" type="button"
        :class="index === 0 ? 'sm-account-primary' : 'sm-account-secondary'"
        :aria-label="`${action.no}번 ${action.label}`" @click="$emit('open', action.id)">
        <span class="sm-action-no" aria-hidden="true">{{ action.no }}</span>
        <span>{{ action.label }}</span>
      </button>
    </div>
  </section>
</template>
