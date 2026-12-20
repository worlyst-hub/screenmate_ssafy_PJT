<script setup>
import InfoCard from './InfoCard.vue'
import { weatherIcon, dustSegments } from '../view/widgetView.js'
defineProps({ widget: Object })
</script>
<template>
  <section v-if="widget.weather" class="sm-widget sm-weather"><h2>날씨</h2>
    <div class="sm-weather-main">
      <div class="sm-weather-state"><span class="sm-weather-icon" aria-hidden="true">{{ weatherIcon(widget.weather.state) }}</span><span>{{ widget.weather.state }}</span></div>
      <div><strong class="sm-weather-temp">{{ widget.weather.temp }}</strong>
        <p v-if="widget.weather.high || widget.weather.low" class="sm-weather-range"><span v-if="widget.weather.high">최고 {{ widget.weather.high }}</span><span v-if="widget.weather.high && widget.weather.low"> / </span><span v-if="widget.weather.low">최저 {{ widget.weather.low }}</span></p></div>
    </div>
    <p v-if="widget.weather.extra" class="sm-dust"><span v-for="(part, index) in dustSegments(widget.weather.extra)" :key="index" :class="part.level ? `sm-dust-${part.level}` : ''">{{ part.text }}</span></p>
  </section>
  <InfoCard v-else :info="{ title: '날씨', lines: [widget.text] }" />
</template>
