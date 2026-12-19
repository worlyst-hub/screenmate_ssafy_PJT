<script setup>
import { useAuthStore } from '../stores/auth.js'
import AccountPage from '../components/AccountPage.vue'
const auth = useAuthStore()
const steps = ['📥 ScreenMate를 설치해요', '⌨ Alt+S를 눌러 쉬운 화면을 열어요', '☝ 번호를 누르거나 “2번 눌러 줘”라고 말해요']
</script>

<template>
  <AccountPage>
    <p v-if="auth.isLoggedIn" class="fw-bold">반가워요! 나에게 편한 화면으로 시작해 보세요.</p>
    <h1>어떤 사이트든 크고 쉽게</h1>
    <p>ScreenMate는 복잡한 웹 화면 위에 크고 쉬운 화면을 보여 줘요.<br />작은 글씨는 크게 보고, 긴 글은 요약해서 듣고, 말로 버튼을 눌러 보세요.</p>
    <div class="d-flex flex-wrap gap-3 my-4">
      <RouterLink to="/install" class="btn btn-primary" aria-label="1 설치 방법 보기">1 📥 설치 방법 보기</RouterLink>
      <RouterLink v-if="auth.isLoggedIn" to="/settings" class="btn btn-outline-dark" aria-label="2 내 설정">2 ⚙ 내 설정</RouterLink>
      <RouterLink v-else to="/signup" class="btn btn-outline-dark" aria-label="2 회원가입">2 ✎ 회원가입</RouterLink>
    </div>
    <section aria-labelledby="comparison-title" class="my-5">
      <h2 id="comparison-title">복잡한 화면을 쉬운 화면으로</h2>
      <div class="comparison">
        <figure class="card p-3 m-0">
          <figcaption class="fw-bold mb-3">바꾸기 전 · 작은 글씨가 빽빽해요</figcaption>
          <div class="dense-demo" aria-hidden="true"><div v-for="row in 8" :key="row" class="demo-row"><i /><i /><i /><i /></div></div>
        </figure>
        <span class="comparison-arrow" aria-hidden="true">→</span>
        <figure class="card p-3 m-0">
          <figcaption class="fw-bold mb-3">바꾼 뒤 · 큰 번호로 골라요</figcaption>
          <div class="easy-demo" role="img" aria-label="큰 번호로 정리한 예시 화면: 1 소식 보기, 2 찾아보기, 3 도움 받기">
            <div>1 📰 소식 보기</div><div>2 ⌕ 찾아보기</div><div>3 ☎ 도움 받기</div>
          </div>
        </figure>
      </div>
      <p class="mt-2">이해를 돕기 위한 예시 화면이에요.</p>
    </section>
    <section class="my-5" aria-labelledby="steps-title">
      <h2 id="steps-title">세 단계로 시작해요</h2>
      <ol class="guide-grid list-unstyled"><li v-for="(step, index) in steps" :key="step" class="card p-3"><strong>{{ index + 1 }}단계</strong><p class="mb-0">{{ step }}</p></li></ol>
    </section>
    <section aria-labelledby="features-title">
      <h2 id="features-title">이런 일을 도와드려요</h2>
      <div class="guide-grid">
        <article class="card p-3"><h3>🔎 쉬운 화면</h3><p>큰 글씨와 번호 버튼으로 필요한 일을 찾아요.</p></article>
        <article class="card p-3"><h3>🔊 요약 듣기</h3><p>확장 프로그램이 긴 글의 중요한 내용을 줄여 읽어 줘요.</p></article>
        <article class="card p-3"><h3>🎤 말로 조작</h3><p>“3번 눌러 줘”, “아래로”, “뒤로 가 줘”라고 말해 보세요.</p></article>
        <article class="card p-3"><h3>🤝 설정 나눔</h3><p>나에게 편했던 설정을 함께 나눠요.</p><RouterLink to="/community" aria-label="3 설정 나눔 둘러보기">3 → 설정 나눔 둘러보기</RouterLink></article>
      </div>
    </section>
  </AccountPage>
</template>

<style scoped>
.comparison { display: grid; grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr); gap: 1rem; align-items: stretch; }
.comparison-arrow { align-self: center; font-size: 2rem; }
.dense-demo { display: grid; gap: .6rem; padding: 1rem 0; }
.demo-row { display: flex; gap: .35rem; }
.demo-row i { height: .3rem; background: #59636e; flex: 1; }
.demo-row i:nth-child(2) { flex: 2; }
.easy-demo { display: grid; gap: .6rem; }
.easy-demo div { padding: .6rem; border: 2px solid currentColor; border-radius: .5rem; font-weight: 700; }
@media (max-width: 48rem) { .comparison { grid-template-columns: minmax(0, 1fr); } .comparison-arrow { justify-self: center; transform: rotate(90deg); } }
</style>
