<script setup>
import TabRow from './TabRow.vue'
import InfoCard from './InfoCard.vue'
import ArticleList from './ArticleList.vue'
import ActionGrid from './ActionGrid.vue'
import BlockList from './BlockList.vue'
import InputList from './InputList.vue'
defineProps({ detail: Object })
defineEmits(['back', 'select', 'open', 'read', 'expand'])
</script>
<template>
  <div class="sm-detail-heading"><button type="button" aria-label="0번 처음으로" @click="$emit('back')"><span class="sm-action-no" aria-hidden="true">0</span> ◀ 처음으로</button><h2 tabindex="-1">{{ detail.title }}</h2></div>
  <TabRow v-if="detail.tabs.length" :tabs="detail.tabs" @open="$emit('open', $event)" />
  <InfoCard v-for="(info, index) in detail.info" :key="index" :info="info" />
  <section v-for="group in detail.groups" :key="group.key" class="sm-detail-group">
    <ArticleList v-if="group.kind === 'articles'" :actions="group.actions" @open="$emit('open', $event)" @read="$emit('read', $event)" />
    <ActionGrid v-else :actions="group.actions" @open="$emit('open', $event)" />
  </section>
  <BlockList v-if="detail.blocks" :blocks="detail.blocks" />
  <InputList v-if="detail.inputs" :inputs="detail.inputs" />
  <button v-if="detail.hiddenCount" type="button" class="sm-more" :aria-label="`${detail.hiddenCount}개 더 보기`" :aria-expanded="false" @click="$emit('expand', detail.key)">{{ detail.hiddenCount }}개 더 보기</button>
  <div class="sm-detail-footer"><button type="button" aria-label="0번 처음으로" @click="$emit('back')"><span class="sm-action-no" aria-hidden="true">0</span> ◀ 처음으로</button><button v-if="detail.next" type="button" :aria-label="`다음: ${detail.next.title}`" @click="$emit('select', detail.next.key)">다음: {{ detail.next.title }} ▶</button></div>
</template>
