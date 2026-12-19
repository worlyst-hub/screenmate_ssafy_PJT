<script setup>
import { computed, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { categories, targets, listPosts } from '../../api/community.js'
import SettingSummary from '../../components/SettingSummary.vue'
const route = useRoute(), router = useRouter()
const posts = ref([]), page = ref(0), hasNext = ref(false), loading = ref(false), error = ref('')
const category = computed(() => Object.hasOwn(categories, route.query.category) ? route.query.category : 'share')
const target = computed(() => Object.hasOwn(targets, route.query.target) ? route.query.target : '')
let requestId = 0
function filter(nextCategory, nextTarget) {
  router.replace({ query: { ...route.query, category: nextCategory, target: nextTarget } })
}
async function load(reset = false) {
  if (!reset && loading.value) return
  const request = ++requestId
  if (reset) { posts.value = []; page.value = 0; hasNext.value = false }
  loading.value = true
  error.value = ''
  const nextPage = page.value + 1
  try {
    const { data } = await listPosts({ category: category.value, target: target.value, page: nextPage })
    if (request !== requestId) return
    posts.value.push(...data.results)
    page.value = nextPage
    hasNext.value = Boolean(data.next)
  } catch { if (request === requestId) error.value = '글을 불러오지 못했어요. 다시 시도해 주세요.' }
  finally { if (request === requestId) loading.value = false }
}
watch([category, target], () => load(true), { immediate: true })
</script>
<template>
  <section>
    <div class="d-flex justify-content-between align-items-center flex-wrap gap-3 mb-4">
      <h1>설정 나눔</h1>
      <RouterLink class="btn btn-primary" to="/community/new" aria-label="1 글쓰기">1 ✎ 글쓰기</RouterLink>
    </div>
    <div class="d-flex flex-wrap gap-3 mb-4" aria-label="분류 고르기">
      <button v-for="(label, key, index) in categories" :key="key" type="button" class="btn" :class="category === key ? 'btn-dark' : 'btn-outline-dark'" :aria-label="(index + 2) + ' ' + label" :aria-pressed="category === key" @click="filter(key, target)">{{ index + 2 }} {{ key === 'share' ? '⚙' : '❔' }} {{ label }}</button>
    </div>
    <label for="target-filter" class="form-label">누구에게 맞는 내용인가요?</label>
    <select id="target-filter" class="form-select mb-4" :value="target" @change="filter(category, $event.target.value)">
      <option value="">전체</option>
      <option v-for="(label, key) in targets" :key="key" :value="key">{{ label }}</option>
    </select>
    <p v-if="error" role="alert">{{ error }}</p>
    <button v-if="error" type="button" class="btn btn-outline-dark mb-3" aria-label="4 다시 불러오기" :disabled="loading" @click="load()">4 ↻ 다시 불러오기</button>
    <p v-if="!loading && !error && !posts.length">아직 나눈 설정이 없어요. 첫 번째로 나눠 주세요</p>
    <div class="d-grid gap-4">
      <RouterLink v-for="post in posts" :key="post.id" :to="'/community/' + post.id" class="post-card card p-4">
        <p class="h3">{{ targets[post.target] }}</p>
        <h2 class="h4">{{ post.title }}</h2>
        <SettingSummary :settings="post.setting_snapshot" />
        <p class="excerpt">{{ post.content.split('\n')[0] }}</p>
        <p class="mb-0">♥ 좋아요 {{ post.like_count }} · 💬 댓글 {{ post.comment_count }}</p>
      </RouterLink>
    </div>
    <p v-if="loading" role="status" class="mt-4">글을 불러오고 있어요…</p>
    <button v-if="hasNext" type="button" class="btn btn-outline-dark mt-4" aria-label="5 더 보기" :disabled="loading" @click="load()">5 ＋ 더 보기</button>
  </section>
</template>
<style scoped>
.post-card { display: block; text-decoration: none; color: #212529; border: 2px solid #6c757d; }
.post-card:hover { background: #eef4ff; border-color: #084298; }
.excerpt { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
button, select { font-size: inherit; min-height: 48px; }
</style>
