<template>
  <h1>ScreenMate 수집 결과</h1>
  <section aria-live="polite" aria-label="페이지 수집 결과">
    <p v-if="pageModel === undefined">페이지를 읽고 있어요</p>
    <p v-else-if="pageModel === null">이 페이지는 아직 읽지 못했어요</p>
    <template v-else>
      <h2>{{ pageModel.title || '제목 없는 페이지' }}</h2>
      <p>
        글 블록 {{ pageModel.blocks.length }}개 ·
        버튼 {{ pageModel.actions.length }}개 ·
        입력칸 {{ pageModel.inputs.length }}개 ·
        메뉴 {{ pageModel.nav.length }}개
      </p>
      <h2>버튼 목록 (앞 10개)</h2>
      <p>아직 이 목록에서 버튼을 누를 수는 없어요.</p>
      <ul v-if="pageModel.actions.length" aria-label="수집한 버튼 이름">
        <li v-for="action in pageModel.actions.slice(0, 10)" :key="action.id">
          {{ action.no }} · {{ action.label }}
        </li>
      </ul>
      <p v-else>수집한 버튼이 없어요.</p>
    </template>
  </section>
  <button type="button" aria-label="1번 ScreenMate 쉬운 화면 끄기" @click="onClose">
    1 · ✕ 끄기
  </button>
</template>

<script setup>
defineProps({
  pageModel: { type: Object, default: undefined },
  onClose: { type: Function, required: true },
})
</script>
