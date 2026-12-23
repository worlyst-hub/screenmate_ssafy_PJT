<script setup>
import { reactive } from 'vue'
import { spokenLabel, typeMark } from '../view/easyView.js'
const failedImages = reactive(new Set())
defineProps({ widget: Object })
defineEmits(['open', 'expand'])
</script>
<template>
  <section class="sm-widget" :aria-label="widget.title">
    <div class="sm-widget-heading"><h2>{{ widget.title }}</h2>
      <div v-if="widget.tabs.length" class="sm-tabs" aria-label="주요 소식 분류">
        <button v-for="tab in widget.tabs" :key="tab.id" type="button" :aria-label="tab.label"
          :aria-pressed="tab.selected" @click="$emit('open', tab.id)"><span v-if="tab.interested" aria-hidden="true">★ </span>{{ tab.label }}</button>
      </div></div>
    <ul class="sm-widget-list">
      <li v-for="item in widget.items" :key="item.id">
        <button type="button" :aria-label="`${item.no}번 ${spokenLabel(item, item.title)}`" @click="$emit('open', item.id)">
          <span class="sm-action-no" aria-hidden="true">{{ item.no }}</span>
          <span v-if="item.image" class="sm-widget-photo" aria-hidden="true">
            <img v-if="!failedImages.has(item.image)" :src="item.image" alt="" loading="lazy" referrerpolicy="no-referrer" @error="failedImages.add(item.image)">
          </span>
          <span class="sm-widget-story"><strong><span v-if="typeMark(item)" class="sm-type">{{ typeMark(item) }} </span>{{ item.title }}<span v-if="item.duration || item.price" class="sm-type-extra"> {{ item.duration || `${item.price}원` }}</span></strong><span v-if="item.image && item.source" class="sm-widget-source">{{ item.source }}</span></span>
          
        </button>
      </li>
    </ul>
    <button v-if="widget.more" type="button" :aria-label="`${widget.more.no}번 ${widget.more.label}`" @click="$emit('expand', widget.key)"><span class="sm-action-no" aria-hidden="true">{{ widget.more.no }}</span> {{ widget.more.label }} ▼</button>
    <div v-if="widget.pager" class="sm-widget-pager">
      <button v-if="widget.pager.prev" type="button" :aria-label="`${widget.pager.prev.no}번 이전`" @click="$emit('open', widget.pager.prev.id)"><span class="sm-action-no" aria-hidden="true">{{ widget.pager.prev.no }}</span> ◀ 이전</button>
      <span v-if="widget.pager.current !== null">{{ widget.tabs.find(tab => tab.selected)?.label || widget.title }} {{ widget.pager.current }} / {{ widget.pager.total }}</span>
      <button v-if="widget.pager.next" type="button" :aria-label="`${widget.pager.next.no}번 다음`" @click="$emit('open', widget.pager.next.id)"><span class="sm-action-no" aria-hidden="true">{{ widget.pager.next.no }}</span> 다음 ▶</button>
    </div>
  </section>
</template>
