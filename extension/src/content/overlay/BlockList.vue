<script setup>
import { computed, ref } from 'vue'
import { glossary } from '../../menu/glossary.js'

const props = defineProps({ blocks: { type: Array, required: true } })
const expanded = ref({})
const terms = computed(() => glossary(props.blocks.map(block =>
  block.fullText || block.text || block.items?.join(' ') || '').join(' ')).slice(0, 10))
</script>

<template>
  <div class="sm-block-list">
    <details v-if="terms.length">
      <summary>어려운 말 {{ terms.length }}개 풀이 보기</summary>
      <dl v-for="entry in terms" :key="entry.term">
        <dt>{{ entry.term }}</dt><dd>{{ entry.alternative }}</dd>
      </dl>
    </details>
    <div v-for="(block, index) in blocks" :key="block.id" class="sm-block">
      <h3 v-if="block.type === 'heading'">{{ block.text }}</h3>
      <template v-else-if="block.type === 'paragraph'">
        <p>{{ expanded[block.id] ? block.fullText : block.text }}{{ block.truncated && !expanded[block.id] ? '…' : '' }}</p>
        <button
          v-if="block.truncated"
          type="button"
          :aria-label="`글 ${index + 1}번 ${expanded[block.id] ? '접기' : '전체 보기'}`"
          :aria-expanded="!!expanded[block.id]"
          @click="expanded[block.id] = !expanded[block.id]"
        >
          {{ expanded[block.id] ? '접기' : '전체 보기' }}
        </button>
      </template>
      <template v-else-if="block.type === 'list'">
        <ul>
          <li v-for="(item, itemIndex) in (expanded[block.id] ? block.allItems : block.items)" :key="itemIndex">
            {{ item }}
          </li>
        </ul>
        <button
          v-if="block.hiddenCount"
          type="button"
          :aria-label="`목록 ${index + 1}번 ${expanded[block.id] ? '접기' : '더 보기'}`"
          :aria-expanded="!!expanded[block.id]"
          @click="expanded[block.id] = !expanded[block.id]"
        >
          {{ expanded[block.id] ? '접기' : `더 보기 (${block.hiddenCount}개)` }}
        </button>
      </template>
      <div
        v-else-if="block.type === 'table'"
        class="sm-table-scroll"
        tabindex="0"
        role="region"
        :aria-label="`표 ${index + 1}번, 앞 5행까지`"
      >
        <table>
          <caption>표 {{ index + 1 }} · 앞 5행까지 보여 드려요</caption>
          <tbody>
            <tr v-for="(row, rowIndex) in block.rows" :key="rowIndex">
              <td v-for="(cell, cellIndex) in row" :key="cellIndex">{{ cell }}</td>
            </tr>
          </tbody>
        </table>
      </div>
      <p v-else>{{ block.text }}</p>
    </div>
  </div>
</template>
