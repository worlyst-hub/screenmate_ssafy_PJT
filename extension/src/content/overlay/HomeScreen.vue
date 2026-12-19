<script setup>
import DialogCard from './DialogCard.vue'
import SummaryCard from './SummaryCard.vue'
import SearchBar from './SearchBar.vue'
import InfoCard from './InfoCard.vue'
import ShortcutGrid from './ShortcutGrid.vue'
import CategoryCard from './CategoryCard.vue'
import ActionGrid from './ActionGrid.vue'
import RecommendRow from './RecommendRow.vue'
import { homeNumbers } from '../recommend.js'
defineProps({ home: Object })
defineEmits(['open', 'read', 'command', 'select', 'hidden'])
</script>
<template>
  <DialogCard v-if="home.dialog" :dialog="home.dialog" @open="$emit('open', $event)" />
  <SummaryCard v-if="home.summary" :summary="home.summary" @read="$emit('read')" />
  <SearchBar v-if="home.search" :search="home.search" @command="$emit('command', $event)" />
  <RecommendRow :numbers="homeNumbers(home)" @command="$emit('command', $event)" />
  <section v-if="home.info.length" class="sm-section"><h2>지금 정보</h2><div class="sm-info-grid"><InfoCard v-for="(info, index) in home.info" :key="index" :info="info" /></div></section>
  <section v-if="home.shortcuts.length" class="sm-section"><h2>바로 가기</h2><ShortcutGrid :actions="home.shortcuts" @open="$emit('open', $event)" /></section>
  <section v-if="home.cards.length" class="sm-section"><h2>골라 보기</h2><div class="sm-category-grid"><CategoryCard v-for="card in home.cards" :key="card.key" :card="card" @select="$emit('select', $event)" /></div></section>
  <section v-if="home.accounts.length" class="sm-section"><h2>내 계정</h2><ActionGrid :actions="home.accounts" @open="$emit('open', $event)" /></section>
  <div v-if="home.hiddenNote" class="sm-hidden-note"><p>{{ home.hiddenNote }}</p><button type="button" aria-label="숨긴 것 보기" @click="$emit('hidden')">숨긴 것 보기</button></div>
</template>
