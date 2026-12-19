<script setup>
defineProps({ widget: Object })
defineEmits(['open'])
</script>
<template>
  <section class="sm-widget"><h2>{{ widget.title }}</h2><p>{{ widget.rank.no }}위 · {{ widget.rank.text }}</p>
    <button v-if="widget.next" type="button" :aria-label="`${widget.next.no}번 다음 순위`" @click="$emit('open', widget.next.id)">{{ widget.next.no }} 다음 순위 ▶</button>
  </section>
</template>
