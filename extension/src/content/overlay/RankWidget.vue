<script setup>
defineProps({ widget: Object })
defineEmits(['open'])
</script>
<template>
  <section class="sm-widget sm-rank"><h2>실시간 트렌드</h2>
    <div class="sm-rank-line"><span class="sm-rank-pill">{{ widget.rank.no }}위</span><strong>{{ widget.rank.text }}</strong>
      <button v-if="widget.next" class="sm-text-link" type="button" :aria-label="`${widget.next.no}번 다음 순위`" @click="$emit('open', widget.next.id)"><span class="sm-action-no" aria-hidden="true">{{ widget.next.no }}</span> 다음 순위 ▶</button></div>
  </section>
</template>
