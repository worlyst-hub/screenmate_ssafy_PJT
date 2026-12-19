<script setup>
defineProps({ id: String, errors: [Array, String] })
</script>

<template>
  <div v-if="errors?.length" :id="id" class="field-errors" role="alert">
    <p v-for="(message, index) in (Array.isArray(errors) ? errors : [errors])" :key="index" class="mb-1">{{ message }}</p>
  </div>
</template>
