<script setup>
defineProps({ widget: Object })
</script>
<template>
  <section class="sm-widget sm-stock"><h2>{{ widget.title }}</h2>
    <ul class="sm-stock-list"><li v-for="row in widget.stock" :key="row.name"><strong>{{ row.name }}</strong><span>{{ row.value }}</span><span :class="['sm-stock-change', row.dir]">{{ row.dir === 'up' ? '▲' : row.dir === 'down' ? '▼' : '―' }} {{ row.change }}</span></li></ul>
  </section>
</template>
