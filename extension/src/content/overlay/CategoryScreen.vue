<script setup>
import CategoryCarousel from './CategoryCarousel.vue'
import ArticleList from './ArticleList.vue'
import BlockList from './BlockList.vue'
import InputList from './InputList.vue'
defineProps({ view: Object })
defineEmits(['back', 'choose', 'chip', 'open', 'read', 'expand', 'page'])
</script>
<template>
  <div class="sm-portal sm-cat-screen">
    <div class="sm-cat-head">
      <button type="button" class="sm-cat-back" :aria-label="view.path.length > 1 ? '0번 한 단계 뒤로' : '0번 처음으로'" @click="$emit('back')">
        <span class="sm-action-no" aria-hidden="true">0</span> ◀ {{ view.path.length > 1 ? '뒤로' : '처음으로' }}
      </button>
      <h2 tabindex="-1">{{ view.crumbs.join(' › ') }}</h2>
    </div>
    <nav v-if="view.chips.length" class="sm-cat-chips" aria-label="다른 카테고리">
      <span class="sm-cat-chips-label">다른 카테고리로</span>
      <button v-for="chip in view.chips" :key="chip.key" type="button" :aria-label="`${chip.title} 카테고리로 가기`" @click="$emit('chip', chip.key)">{{ chip.title }}</button>
    </nav>
    <p v-if="view.loading" class="sm-cat-loading" role="status">원래 화면에서 "{{ view.current.title }}"을(를) 불러오고 있어요. 바뀌지 않으면 0번으로 돌아가세요.</p>
    <template v-if="view.carousel">
      <p class="sm-cat-range">{{ view.total }}개 중 {{ view.range[0] }}~{{ view.range[1] }}번째예요. 좌우로 넘기거나 번호로 고르세요.</p>
      <CategoryCarousel :cards="view.carousel" :label="view.current.title" @choose="$emit('choose', $event)" />
    </template>
    <template v-if="view.articles">
      <ArticleList :actions="view.articles.map(item => ({ ...item }))" @open="$emit('open', $event)" @read="$emit('read', $event)" />
      <button v-if="view.more" type="button" class="sm-more" :aria-label="`${view.more.no}번 ${view.more.label}`" @click="$emit('expand', view.current.key)"><span class="sm-action-no" aria-hidden="true">{{ view.more.no }}</span> {{ view.more.label }} ▼</button>
    </template>
    <BlockList v-if="view.blocks" :blocks="view.blocks" />
    <InputList v-if="view.inputs" :inputs="view.inputs" />
    <div class="sm-cat-footer">
      <button type="button" :aria-label="view.path.length > 1 ? '0번 한 단계 뒤로' : '0번 처음으로'" @click="$emit('back')"><span class="sm-action-no" aria-hidden="true">0</span> ◀ {{ view.path.length > 1 ? '뒤로' : '처음으로' }}</button>
      <button v-if="view.nextPage" type="button" class="sm-cat-next" :aria-label="`${view.nextPage.no}번 ${view.nextPage.label}`" @click="$emit('page', view.current.key)"><span class="sm-action-no" aria-hidden="true">{{ view.nextPage.no }}</span> {{ view.nextPage.label }} ▶</button>
    </div>
  </div>
</template>
