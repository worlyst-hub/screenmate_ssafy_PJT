<script setup>
import SearchBar from './SearchBar.vue'
import SummaryCard from './SummaryCard.vue'
import CategoryCarousel from './CategoryCarousel.vue'
import WeatherWidget from './WeatherWidget.vue'
import StockWidget from './StockWidget.vue'
import RankWidget from './RankWidget.vue'
import InterestBar from './InterestBar.vue'
defineProps({ view: Object })
defineEmits(['choose', 'command', 'read', 'open'])
</script>
<template>
  <div class="sm-portal sm-cat-home">
    <p class="sm-cat-intro"><strong>{{ (view.header?.siteName || '이 페이지').split(' · ').at(-1) }} 첫 화면이에요.</strong> 보고 싶은 것을 고르세요. 좌우로 넘겨도 돼요.</p>
    <SummaryCard v-if="view.summary" :summary="view.summary" @read="$emit('read')" />
    <SearchBar v-if="view.search" :search="view.search" @command="$emit('command', $event)" />
    <CategoryCarousel v-if="view.cards.length" :cards="view.cards" label="카테고리" @choose="$emit('choose', $event)" />
    <section v-if="view.info.length" class="sm-cat-info" aria-label="지금 정보">
      <template v-for="widget in view.info" :key="widget.key">
        <WeatherWidget v-if="widget.kind === 'weather'" :widget="widget" />
        <StockWidget v-else-if="widget.kind === 'stock'" :widget="widget" />
        <RankWidget v-else-if="widget.kind === 'rank'" :widget="widget" @open="$emit('open', $event)" />
      </template>
    </section>
    <InterestBar v-if="view.interestBar?.mode" :interest="view.interestBar" />
    <p v-if="view.hidden" class="sm-others-hidden">{{ view.hidden }}</p>
  </div>
</template>
