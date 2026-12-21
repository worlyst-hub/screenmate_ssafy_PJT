<script setup>
import { computed, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { categories, targets as targetLabels, listPosts } from '../../api/community.js'
import SettingSummary from '../../components/SettingSummary.vue'
// 공통 API 이름표는 유지하고 화면에서는 장식 아이콘을 뺀다.
const targets = Object.fromEntries(Object.entries(targetLabels).map(([key, label]) => [key, label.replace(/^[👓✋🌱🔊🌼]\s*/u, '')]))
const route = useRoute(), router = useRouter()
const posts = ref([]), page = ref(1), totalPages = ref(1), loading = ref(false), error = ref('')
const category = computed(() => Object.hasOwn(categories, route.query.category) ? route.query.category : '')
const target = computed(() => Object.hasOwn(targets, route.query.target) ? route.query.target : '')
const categoryChoices = { '': '전체', ...categories }
const pageNumbers = computed(() => {
  const start = Math.max(1, Math.min(page.value - 2, totalPages.value - 4))
  return Array.from({ length: Math.min(5, totalPages.value) }, (_, index) => start + index)
})
let requestId = 0
function filter(nextCategory, nextTarget) {
  router.replace({ query: { ...route.query, category: nextCategory, target: nextTarget } })
}
async function load(nextPage = 1) {
  const request = ++requestId
  loading.value = true
  error.value = ''
  try {
    const { data } = await listPosts({ category: category.value, target: target.value, page: nextPage })
    if (request !== requestId) return
    posts.value = data.results
    page.value = nextPage
    // 첫 페이지에서 서버가 정한 페이지 크기를 읽는다.
    if (nextPage === 1) totalPages.value = Math.max(1, Math.ceil(data.count / (data.results.length || 1)))
  } catch { if (request === requestId) error.value = '글을 불러오지 못했어요. 다시 시도해 주세요.' }
  finally { if (request === requestId) loading.value = false }
}
watch([category, target], () => { posts.value = []; page.value = 1; totalPages.value = 1; void load(1) }, { immediate: true })
</script>
<template>
  <section :aria-busy="loading">
    <div class="d-flex justify-content-between align-items-center flex-wrap gap-3 mb-4">
      <div><h1>설정 나눔</h1><p class="muted mb-0">나에게 편했던 설정, 함께 나누면 더 쉬워져요.</p></div>
      <RouterLink class="btn btn-primary" to="/community/new" aria-label="글쓰기">글쓰기</RouterLink>
    </div>
    <div class="community-filters">
      <div class="chip-row" aria-label="분류 고르기">
        <button v-for="(label, key) in categoryChoices" :key="key" type="button" class="chip-button" :aria-label="label" :aria-pressed="category === key" @click="filter(key, target)"><span>{{ label }}</span></button>
      </div>
      <div><label for="target-filter" class="form-label">누구에게 맞는 내용인가요?</label><select id="target-filter" class="form-select" :value="target" @change="filter(category, $event.target.value)"><option value="">전체</option><option v-for="(label, key) in targets" :key="key" :value="key">{{ label }}</option></select></div>
    </div>
    <p v-if="error" role="alert">{{ error }}</p>
    <button v-if="error" type="button" class="btn btn-outline-dark mb-3" aria-label="다시 불러오기" :disabled="loading" @click="load(page)">다시 불러오기</button>
    <p v-if="!loading && !error && !posts.length" class="card p-4">아직 나눈 설정이 없어요. 첫 번째로 나눠 주세요</p>
    <div class="post-grid">
      <RouterLink v-for="post in posts" :key="post.id" :to="'/community/' + post.id" class="post-card card">
        <SettingSummary :settings="post.setting_snapshot" />
        <span v-if="!post.setting_snapshot" class="setting-chip">{{ post.category_label }}</span>
        <h2 class="h4">{{ post.title }}</h2>
        <p class="excerpt">{{ post.content.split('\n')[0] }}</p>
        <p class="muted">{{ targets[post.target] }}</p>
        <p class="post-meta mb-0"><span class="heart">좋아요 {{ post.like_count }}</span> · 댓글 {{ post.comment_count }} · {{ post.author }}</p>
      </RouterLink>
    </div>
    <p v-if="loading" role="status" class="mt-4">글을 불러오고 있어요…</p>
    <nav v-if="posts.length" class="pagination-row" aria-label="글 목록 페이지">
      <button type="button" aria-label="이전 페이지" :disabled="loading || page <= 1" @click="load(page - 1)">이전</button>
      <button v-for="number in pageNumbers" :key="number" type="button" :aria-label="number + ' 페이지'" :aria-current="page === number ? 'page' : undefined" :disabled="loading" @click="load(number)">{{ number }}</button>
      <button type="button" aria-label="다음 페이지" :disabled="loading || page >= totalPages" @click="load(page + 1)">다음</button>
    </nav>
  </section>
</template>
<style scoped>
.community-filters { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 1rem; margin-bottom: 1.5rem; }
.pagination-row { display: flex; flex-wrap: wrap; justify-content: center; gap: .4rem; margin-top: 2rem; }
.pagination-row button { border-radius: 999px; }
.pagination-row [aria-current="page"] { background: var(--sm-yellow); color: #1F2328; }
</style>
