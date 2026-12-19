<script setup>
defineProps({ interest: Object })
</script>
<template><div class="sm-interest" role="status"><p v-if="interest.mode">내 관심사{{ interest.mode === 'auto' ? ' (자동)' : '' }}: {{ interest.labels.join(' · ') || '선택 없음' }}</p><p v-else>관심사를 고르면 맞춰 보여 줘요</p><p>관심사는 서비스 설정에서 바꿀 수 있어요</p></div></template>
