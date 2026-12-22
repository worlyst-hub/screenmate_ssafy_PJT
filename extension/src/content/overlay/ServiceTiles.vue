<script setup>
import SiteIcon from './SiteIcon.vue'
import { recommendedCommand } from '../recommend.js'
defineProps({ tiles: { type: Array, required: true } })
const emit = defineEmits(['open', 'command'])
// ★ 추천 칸은 추천 기록에 남도록 추천 명령으로 보낸다.
const press = tile => tile.recommended ? emit('command', recommendedCommand(tile.id)) : emit('open', tile.id)
</script>
<template>
  <section class="sm-services" aria-labelledby="sm-services-title">
    <h2 id="sm-services-title">자주 쓰는 서비스</h2>
    <div class="sm-service-grid">
      <button v-for="tile in tiles" :key="tile.id" type="button" class="sm-service"
        :class="{ 'sm-service-recommended': tile.recommended }"
        :aria-label="tile.recommended ? `${tile.no}번 ${tile.label}, 추천${tile.reason ? `: ${tile.reason}` : ''}` : `${tile.no}번 ${tile.label}`"
        @click="press(tile)">
        <span class="sm-service-top">
          <span class="sm-action-no" aria-hidden="true">{{ tile.no }}</span>
          <SiteIcon :icon="tile.icon" />
        </span>
        <span class="sm-service-name"><span v-if="tile.recommended" aria-hidden="true">★ </span>{{ tile.label }}</span>
        <span v-if="tile.recommended && tile.reason && tile.reason !== '화면 위쪽의 주요 버튼이에요'" class="sm-service-reason" aria-hidden="true">{{ tile.reason }}</span>
      </button>
    </div>
  </section>
</template>
