<script setup>
import TabRow from './TabRow.vue'
defineProps({ widget: Object })
defineEmits(['open', 'expand'])
</script>
<template>
  <section class="sm-widget" :aria-label="widget.title">
    <h2>{{ widget.title }}</h2>
    <TabRow :tabs="widget.tabs" @open="$emit('open', $event)" />
    <ul class="sm-widget-list">
      <li v-for="item in widget.items" :key="item.id">
        <button type="button" :aria-label="`${item.no}번 ${item.title}`" @click="$emit('open', item.id)">
          <span class="sm-action-no" aria-hidden="true">{{ item.no }}</span>
          <img v-if="item.image" :src="item.image" alt="" loading="lazy" referrerpolicy="no-referrer">
          <span class="sm-widget-story"><span>{{ item.title }}</span><span v-if="item.source" class="sm-widget-source">{{ item.source }}</span></span>
          <span aria-hidden="true">↗</span>
        </button>
      </li>
    </ul>
    <button v-if="widget.more" type="button" :aria-label="`${widget.more.no}번 ${widget.more.label}`" @click="$emit('expand', widget.key)">{{ widget.more.no }} {{ widget.more.label }} ▼</button>
    <div v-if="widget.pager" class="sm-widget-pager">
      <button v-if="widget.pager.prev" type="button" :aria-label="`${widget.pager.prev.no}번 이전`" @click="$emit('open', widget.pager.prev.id)">{{ widget.pager.prev.no }} ◀ 이전</button>
      <span v-if="widget.pager.current !== null">{{ widget.pager.current }} / {{ widget.pager.total }}</span>
      <button v-if="widget.pager.next" type="button" :aria-label="`${widget.pager.next.no}번 다음`" @click="$emit('open', widget.pager.next.id)">{{ widget.pager.next.no }} 다음 ▶</button>
    </div>
  </section>
</template>
