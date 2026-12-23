<script setup>
import { computed } from 'vue'
import SiteIcon from './SiteIcon.vue'
import { recommendedCommand } from '../recommend.js'
const props = defineProps({ tiles: { type: Array, required: true } })
const emit = defineEmits(['open', 'command'])
const recommended = computed(() => props.tiles.find(tile => tile.recommended && tile.reason
  && tile.reason !== '화면 위쪽의 주요 버튼이에요'))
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
        <span class="sm-action-no" aria-hidden="true">{{ tile.no }}</span>
        <span class="sm-service-main">
          <SiteIcon :icon="tile.icon" />
          <span class="sm-service-name">{{ tile.label }}</span>
          <span v-if="tile.recommended" class="sm-service-pick" aria-hidden="true">★<span class="sm-service-pick-text"> 추천</span></span>
        </span>
      </button>
    </div>
    <!-- 이유는 카드 높이를 바꾸지 않도록 카드 줄 아래에 보여 준다. 같은 내용이 버튼의 aria-label에 있다. -->
    <p v-if="recommended" class="sm-service-reason" aria-hidden="true">★ {{ recommended.label }} 추천 이유: {{ recommended.reason }}</p>
  </section>
</template>
