<script setup>
import { ref, watch, nextTick } from 'vue'
import SiteIcon from './SiteIcon.vue'
const props = defineProps({ cards: { type: Array, required: true }, label: { type: String, default: '고르기' } })
const emit = defineEmits(['choose'])
const center = ref(0)
const track = ref(null)
const failed = ref(new Set())
watch(() => props.cards.map(card => card.key).join('|'), () => { center.value = 0 })
// 자동으로 넘기지 않는다. 움직임 줄이기 설정이면 바로 옮긴다.
watch(center, async index => {
  await nextTick()
  const reduce = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches
  track.value?.children[index]?.scrollIntoView?.({ inline: 'center', block: 'nearest', behavior: reduce ? 'auto' : 'smooth' })
})
const move = step => { center.value = (center.value + step + props.cards.length) % props.cards.length }
const countText = card => card.needsOpen ? '눌러서 불러와요' : card.count ? `${card.count}개` : ''
const cardLabel = card => [`${card.no}번 ${card.title}`, card.recommended ? '추천' : '', countText(card)].filter(Boolean).join(', ')
</script>
<template>
  <section class="sm-carousel" :aria-label="label" @keydown.left.prevent="move(-1)" @keydown.right.prevent="move(1)">
    <div ref="track" class="sm-carousel-track">
      <button v-for="(card, index) in cards" :key="card.key" type="button" class="sm-cat-card"
        :class="{ 'sm-cat-center': index === center, 'sm-cat-recommended': card.recommended }"
        :aria-label="cardLabel(card)" @focus="center = index" @click="emit('choose', card)">
        <span class="sm-cat-top">
          <span class="sm-action-no" aria-hidden="true">{{ card.no }}</span>
          <span v-if="card.tag" class="sm-cat-tag" aria-hidden="true">{{ card.tag }}</span>
        </span>
        <span class="sm-cat-picture" aria-hidden="true">
          <img v-if="card.image && !failed.has(card.image)" :src="card.image" alt="" loading="lazy" referrerpolicy="no-referrer" @error="failed.add(card.image)">
          <SiteIcon v-else-if="card.icon" :icon="card.icon" />
          <span v-else class="sm-cat-letter">{{ Array.from(card.title)[0] }}</span>
        </span>
        <strong class="sm-cat-title"><span v-if="card.recommended" aria-hidden="true">★ </span>{{ card.title }}</strong>
        <span v-if="card.desc" class="sm-cat-desc" aria-hidden="true">{{ card.desc }}</span>
        <span class="sm-cat-foot" aria-hidden="true"><span>{{ countText(card) }}</span><span v-if="index === center" class="sm-cat-open">열기 ›</span></span>
      </button>
    </div>
    <div v-if="cards.length > 1" class="sm-carousel-nav">
      <button type="button" aria-label="이전 카드로 넘기기" @click="move(-1)"><span aria-hidden="true">◀</span> 이전</button>
      <span class="sm-carousel-dots" aria-hidden="true"><span v-for="(card, index) in cards" :key="card.key" :class="{ 'sm-dot-on': index === center }"></span></span>
      <button type="button" aria-label="다음 카드로 넘기기" @click="move(1)">다음 <span aria-hidden="true">▶</span></button>
    </div>
  </section>
</template>
