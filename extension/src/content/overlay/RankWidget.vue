<script setup>
import { computed } from 'vue'
const props = defineProps({ widget: Object })
defineEmits(['open'])
// 줄 수는 오른쪽 칸 높이에 맞춰 view가 정한다(widget.lines). 누를 수 있는 줄은 번호 버튼.
const lines = computed(() => props.widget.lines ?? [props.widget.rank])
const trendName = { new: '새로 오름', up: '오름', down: '내림' }
const trendMark = { new: 'N', up: '▲', down: '▼' }
</script>
<template>
  <section class="sm-widget sm-rank"><h2>{{ widget.title && widget.title !== '실시간' ? widget.title : '실시간 트렌드' }}</h2>
    <ol class="sm-rank-list">
      <li v-for="line in lines" :key="line.no">
        <button v-if="line.target" type="button" class="sm-rank-line sm-rank-open"
          :aria-label="`${line.actionNo}번 ${line.no}위 ${line.text}${trendName[line.trend] ? `, ${trendName[line.trend]}` : ''}`"
          @click="$emit('open', line.target)">
          <span class="sm-action-no" aria-hidden="true">{{ line.actionNo }}</span>
          <span class="sm-rank-pill" aria-hidden="true">{{ line.no }}위</span><strong aria-hidden="true">{{ line.text }}</strong>
          <span v-if="trendMark[line.trend]" :class="['sm-rank-trend', `is-${line.trend}`]" aria-hidden="true">{{ trendMark[line.trend] }}</span>
        </button>
        <div v-else class="sm-rank-line"><span class="sm-rank-pill">{{ line.no }}위</span><strong>{{ line.text }}</strong>
          <span v-if="trendMark[line.trend]" :class="['sm-rank-trend', `is-${line.trend}`]" :aria-label="trendName[line.trend]">{{ trendMark[line.trend] }}</span></div>
      </li>
    </ol>
  </section>
</template>
