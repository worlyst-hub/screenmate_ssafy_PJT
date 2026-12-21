<script setup>
import { nextTick, onMounted, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { useAuthStore } from '../stores/auth.js'
import { listPosts } from '../api/community.js'
import SettingSummary from '../components/SettingSummary.vue'
const auth = useAuthStore(), route = useRoute()
const posts = ref([]), loading = ref(true), error = ref('')
const installSteps = ['설치 안내에서 확장 프로그램 파일을 준비해요.', 'Chrome 확장 관리에서 파일을 불러와요.', '주소창 옆에 ScreenMate를 고정해요.', '로그인하고 나에게 맞는 설정을 저장해요.']
const usageSteps = ['이용할 사이트에서 Alt+S를 눌러요.', '큰 번호 버튼으로 필요한 일을 골라요.', '메뉴를 열어 요약을 듣거나 말로 부탁해요.']
const commands = ['2번 눌러 줘', '요약해 줘', '글자 크게', '뒤로 가']
async function loadRecent() {
  loading.value = true
  error.value = ''
  try { const { data } = await listPosts({ page: 1 }); posts.value = data.results.slice(0, 3) }
  catch { error.value = '최근 글을 불러오지 못했어요. 잠시 뒤 다시 시도해 주세요.' }
  finally { loading.value = false }
}
async function scrollToGuide() {
  if (route.hash !== '#guide') return
  await nextTick()
  document.getElementById('guide')?.scrollIntoView()
  document.getElementById('guide')?.focus({ preventScroll: true })
}
watch(() => route.hash, scrollToGuide)
onMounted(() => { void loadRecent(); void scrollToGuide() })
</script>

<template>
  <div class="home-page">
    <section class="hero" aria-labelledby="hero-title">
      <p class="hero-eyebrow">나에게 맞는 웹 이용 도우미, ScreenMate</p>
      <p v-if="auth.isLoggedIn" class="muted">반가워요! 나에게 편한 화면으로 시작해 보세요.</p>
      <h1 id="hero-title">어떤 사이트든,<br /><span class="hero-highlight">크고 쉬운 화면으로</span></h1>
      <p class="hero-description">작은 글씨는 크게, 긴 글은 짧게. 필요한 일은 버튼이나 말로 편하게 해 보세요.</p>
      <div class="comparison">
        <figure class="card demo-window">
          <figcaption><span class="window-dots" aria-hidden="true">● ● ●</span> 원래 화면</figcaption>
          <div class="dense-demo" role="img" aria-label="작은 글과 메뉴가 빽빽한 원래 화면 예시">
            <div class="dense-heading" aria-hidden="true"></div>
            <div v-for="row in 7" :key="row" class="demo-row" aria-hidden="true"><i /><i /><i /><i /></div>
            <div class="dense-tiles" aria-hidden="true"><i /><i /><i /></div>
          </div>
        </figure>
        <span class="comparison-arrow" aria-hidden="true">→</span>
        <figure class="card demo-window easy-window">
          <figcaption><span class="window-dots" aria-hidden="true">● ● ●</span> 쉬운 화면</figcaption>
          <div class="easy-demo" role="img" aria-label="큰 번호로 정리한 예시 화면: 1 소식 보기, 2 찾아보기, 3 도움 받기">
            <div><span class="number-badge">1</span> 📰 소식 보기 <span aria-hidden="true">→</span></div>
            <div><span class="number-badge">2</span> ⌕ 찾아보기 <span aria-hidden="true">→</span></div>
            <div><span class="number-badge">3</span> ☎ 도움 받기 <span aria-hidden="true">→</span></div>
          </div>
        </figure>
      </div>
      <p class="muted">이해를 돕기 위한 예시 화면이에요.</p>
      <div class="hero-actions">
        <RouterLink to="/install" class="btn btn-primary" aria-label="1 설치하기">1 ↓ 설치하기</RouterLink>
        <a href="#guide" class="btn btn-outline-dark" aria-label="2 사용 안내 보기">2 ⓘ 사용 안내 보기</a>
      </div>
    </section>

    <section class="home-section" aria-labelledby="recent-title">
      <div class="section-heading"><div><h2 id="recent-title">설정 나눔 커뮤니티</h2><p class="muted">나에게 편했던 설정과 사용 방법을 함께 나눠요.</p></div><RouterLink to="/community" aria-label="3 커뮤니티 보러 가기">3 → 커뮤니티 보러 가기</RouterLink></div>
      <p v-if="loading" role="status">최근 글을 불러오고 있어요…</p>
      <div v-else-if="error" role="alert"><p>{{ error }}</p><button type="button" aria-label="4 최근 글 다시 불러오기" @click="loadRecent">4 ↻ 다시 불러오기</button></div>
      <p v-else-if="!posts.length" class="card p-4">아직 나눈 설정이 없어요. 첫 번째로 나눠 주세요.</p>
      <div v-else class="post-grid">
        <RouterLink v-for="post in posts" :key="post.id" :to="'/community/' + post.id" class="post-card card">
          <SettingSummary :settings="post.setting_snapshot" />
          <span v-if="!post.setting_snapshot" class="setting-chip">{{ post.category_label }}</span>
          <h3>{{ post.title }}</h3><p class="excerpt">{{ post.content.split('\n')[0] }}</p>
          <p class="post-meta mb-0"><span class="heart">♥ {{ post.like_count }}</span> · 댓글 {{ post.comment_count }} · {{ post.author }}</p>
        </RouterLink>
      </div>
    </section>

    <section id="guide" class="home-section" aria-labelledby="guide-title" tabindex="-1">
      <h2 id="guide-title">사용 안내</h2><p class="muted">처음이어도 괜찮아요. 차근차근 함께 시작해요.</p>
      <div class="guide-columns">
        <article class="card p-4"><h3>↓ 설치 안내</h3><ol class="step-list"><li v-for="(step, index) in installSteps" :key="step"><span class="number-badge">{{ index + 1 }}</span><span>{{ step }}</span></li></ol><RouterLink to="/install" aria-label="5 자세한 설치 안내">5 → 자세한 설치 안내</RouterLink></article>
        <article class="card p-4"><h3>☝ 사용 방법</h3><ol class="step-list"><li v-for="(step, index) in usageSteps" :key="step"><span class="number-badge">{{ index + 1 }}</span><span>{{ step }}</span></li></ol><h3 class="mt-3">말로 하는 명령 예시</h3><div class="setting-chips"><span v-for="command in commands" :key="command" class="setting-chip">“{{ command }}”</span></div></article>
      </div>
    </section>
  </div>
</template>

<style scoped>
.hero { text-align: center; padding: 4rem 1.5rem; border-radius: 40px; background: linear-gradient(135deg, #eef7fc, #f8f2e8); }
.hero-eyebrow { color: var(--sm-link); font-weight: 700; }
.hero h1 { font-size: clamp(2rem, 4vw, 2.8rem); line-height: 1.3; }
.hero-highlight { text-decoration: underline; text-decoration-color: var(--sm-yellow); text-decoration-thickness: .18em; text-underline-offset: .04em; text-decoration-skip-ink: none; }
.hero-description { max-width: 40rem; margin: 1rem auto 2rem; }
.hero-actions, .section-heading { display: flex; flex-wrap: wrap; align-items: center; gap: 1rem; justify-content: center; }
.comparison { display: grid; grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr); gap: 1rem; align-items: stretch; max-width: 1000px; margin: 0 auto 1rem; text-align: left; }
.comparison-arrow { align-self: center; font-size: 2rem; color: var(--sm-link); }
.demo-window { overflow: hidden; margin: 0; }
.demo-window figcaption { padding: .7rem 1rem; border-bottom: 1px solid var(--sm-line); font-weight: 700; }
.window-dots { color: var(--sm-muted); margin-right: .6rem; letter-spacing: .12em; }
.dense-demo { display: grid; gap: .7rem; padding: 1.2rem; }
.dense-heading { width: 55%; height: .6rem; background: var(--sm-muted); margin-bottom: .4rem; }
.demo-row, .dense-tiles { display: flex; gap: .4rem; }
.demo-row i { height: .25rem; background: var(--sm-line); flex: 1; }
.demo-row i:nth-child(2) { flex: 2; }
.dense-tiles i { flex: 1; height: 2.5rem; background: var(--sm-soft); border: 1px solid var(--sm-line); }
.easy-demo { display: grid; gap: .6rem; padding: 1rem; }
.easy-demo > div { display: flex; gap: .5rem; align-items: center; padding: .5rem; border: 1px solid var(--sm-line); border-radius: 10px; font-weight: 700; }
.easy-demo > div > span:last-child { margin-left: auto; }
.easy-window { border-color: var(--sm-ink); }
.home-section { padding: 4rem 0; }
.section-heading { justify-content: space-between; margin-bottom: 1rem; }
.guide-columns { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 1rem; }
.step-list { list-style: none; margin: 1rem 0; padding: 0; display: grid; gap: 1rem; }
.step-list li { display: flex; align-items: flex-start; gap: .7rem; }
@media (max-width: 760px) { .comparison, .guide-columns { grid-template-columns: minmax(0, 1fr); } .comparison-arrow { justify-self: center; transform: rotate(90deg); } }
@media (max-width: 650px) { .hero { padding-inline: .8rem; } }
</style>
