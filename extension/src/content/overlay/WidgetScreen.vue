<script setup>
import SearchBar from './SearchBar.vue'
import InterestBar from './InterestBar.vue'
import ListWidget from './ListWidget.vue'
import AccountWidget from './AccountWidget.vue'
import RankWidget from './RankWidget.vue'
import WeatherWidget from './WeatherWidget.vue'
import StockWidget from './StockWidget.vue'
import OthersRow from './OthersRow.vue'
import ServiceTiles from './ServiceTiles.vue'
defineProps({ view: Object })
defineEmits(['open', 'command', 'select', 'expand', 'others'])
</script>
<template>
  <div class="sm-portal">
    <SearchBar v-if="view.search" :search="view.search" @command="$emit('command', $event)" />
    <ServiceTiles v-if="view.shortcuts?.length" :tiles="view.shortcuts" @open="$emit('open', $event)" @command="$emit('command', $event)" />
    <div class="sm-widget-columns">
      <div class="sm-widget-main">
        <ListWidget v-for="widget in view.main" :key="widget.key" :widget="widget" @open="$emit('open', $event)" @expand="$emit('expand', $event)" />
      </div>
      <aside v-if="view.side.length" class="sm-widget-side" aria-label="지금 정보">
        <template v-for="widget in view.side" :key="widget.key">
          <AccountWidget v-if="widget.kind === 'account'" :widget="widget" @open="$emit('open', $event)" />
          <RankWidget v-else-if="widget.kind === 'rank'" :widget="widget" @open="$emit('open', $event)" />
          <WeatherWidget v-else-if="widget.kind === 'weather'" :widget="widget" />
          <StockWidget v-else-if="widget.kind === 'stock'" :widget="widget" />
        </template>
      </aside>
    </div>
    <OthersRow :others="view.others" :hidden="view.hidden" @toggle="$emit('others')" @select="$emit('select', $event)">
      <InterestBar :interest="view.interestBar" />
    </OthersRow>
  </div>
</template>
