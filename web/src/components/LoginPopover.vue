<script setup>
import { defineAsyncComponent, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
const LoginView = defineAsyncComponent(() => import('../views/LoginView.vue'))

const route = useRoute()
const open = ref(false), root = ref(null), trigger = ref(null), panel = ref(null)
async function close() {
  if (!open.value) return
  open.value = false
  await nextTick()
  trigger.value?.focus()
}
async function toggle() {
  if (open.value) return close()
  open.value = true
  await nextTick()
  panel.value?.querySelector('input')?.focus()
}
function outside(event) {
  if (!open.value || root.value?.contains(event.target)) return
  // 바깥 요소의 기본 포커스 이동이 끝난 뒤 열기 버튼으로 돌려준다.
  void close()
}
function onKey(event) {
  if (!open.value) return
  if (event.key === 'Escape') { event.preventDefault(); void close() }
  if (event.key !== 'Tab') return
  const items = [...panel.value.querySelectorAll('input:not(:disabled), button:not(:disabled), a[href]')]
  const first = items[0], last = items.at(-1)
  if (!first) { event.preventDefault(); return }
  if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus() }
  else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus() }
}
watch(() => route.fullPath, close)
onMounted(() => document.addEventListener('click', outside))
onBeforeUnmount(() => document.removeEventListener('click', outside))
</script>

<template>
  <div ref="root" class="login-anchor" @keydown="onKey">
    <button ref="trigger" type="button" class="btn btn-primary" aria-label="4 로그인" aria-haspopup="dialog" :aria-expanded="open" aria-controls="login-popover" @click="toggle">4 → 로그인</button>
    <div v-if="open" id="login-popover" ref="panel" class="login-popover card" role="dialog" aria-label="로그인">
      <button type="button" class="popover-close" aria-label="5 로그인 창 닫기" @click="close">5 ✕ 닫기</button>
      <LoginView embedded @logged-in="close" @ready="panel?.querySelector('input')?.focus()" />
    </div>
  </div>
</template>

<style scoped>
.login-anchor { position: relative; }
.login-popover { position: absolute; top: calc(100% + .6rem); right: 0; width: min(440px, calc(100vw - 2rem)); padding: 1.2rem; max-height: min(80vh, calc(100dvh - 7rem)); overflow-y: auto; }
.popover-close { align-self: flex-end; margin-bottom: .5rem; }
@media (max-width: 650px) { .login-anchor { position: static; } .login-popover { top: calc(100% + .3rem); right: .8rem; max-height: calc(100dvh - 14rem); } }
</style>
