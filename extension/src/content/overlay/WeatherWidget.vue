<script setup>
import InfoCard from './InfoCard.vue'
defineProps({ widget: Object })
</script>
<template>
  <section v-if="widget.weather" class="sm-widget"><h2>☁ 날씨</h2>
    <p>{{ widget.weather.state }} · {{ widget.weather.temp }}</p>
    <p v-if="widget.weather.high || widget.weather.low"><span v-if="widget.weather.high">최고 {{ widget.weather.high }}</span> <span v-if="widget.weather.low">최저 {{ widget.weather.low }}</span></p>
    <p v-if="widget.weather.extra">{{ widget.weather.extra }}</p>
  </section>
  <InfoCard v-else :info="{ title: '날씨', lines: [widget.text] }" />
</template>
