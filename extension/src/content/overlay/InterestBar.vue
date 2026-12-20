<script setup>
defineProps({ interest: Object })
const settingsUrl = `${(import.meta.env?.VITE_WEB_BASE_URL || 'http://localhost:5173').replace(/\/+$/, '')}/settings`
</script>
<template>
  <div class="sm-interest">
    <div role="status"><span class="sm-interest-label">내 관심사{{ interest.mode === 'auto' ? ' (자동)' : '' }}</span>
      <strong>{{ interest.labels?.join(' · ') || '관심사를 골라 주세요' }}</strong></div>
    <a class="sm-text-link" :href="settingsUrl" target="_blank" rel="noopener noreferrer" aria-label="설정에서 관심사 바꾸기 (새 탭)">설정에서 바꾸기</a>
  </div>
</template>
