<script setup>
import { nextTick, onBeforeUnmount, ref, watch } from 'vue'
const props = defineProps({ open: Boolean, title: { type: String, default: '확인해 주세요' }, busy: Boolean })
const emit = defineEmits(['confirm', 'cancel'])
const panel = ref(null)
const firstButton = ref(null)
let previousFocus
watch(() => props.open, async (open) => {
  if (open) {
    previousFocus = document.activeElement
    await nextTick()
    firstButton.value?.focus()
  } else previousFocus?.focus()
})
function onKey(event) {
  if (event.key === 'Escape') { event.preventDefault(); if (!props.busy) emit('cancel') }
  if (event.key !== 'Tab') return
  const buttons = [...panel.value.querySelectorAll('button:not(:disabled)')]
  if (!buttons.length) { event.preventDefault(); return }
  const first = buttons[0], last = buttons.at(-1)
  if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus() }
  else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus() }
}
onBeforeUnmount(() => previousFocus?.focus())
</script>

<template>
  <Teleport to="body">
    <div v-if="open" class="confirm-backdrop" @keydown="onKey">
      <section ref="panel" class="confirm-panel" role="dialog" aria-modal="true" aria-labelledby="confirm-title" :aria-busy="busy">
        <h2 id="confirm-title">{{ title }}</h2>
        <slot />
        <div class="d-flex gap-3 mt-4">
          <button ref="firstButton" type="button" class="btn btn-outline-dark" aria-label="1 취소" :disabled="busy" @click="emit('cancel')">1 ✕ 취소</button>
          <button type="button" class="btn btn-primary" aria-label="2 확인" :disabled="busy" @click="emit('confirm')">2 ✓ {{ busy ? '처리 중…' : '확인' }}</button>
        </div>
      </section>
    </div>
  </Teleport>
</template>

<style scoped>
.confirm-backdrop { position: fixed; inset: 0; z-index: 2000; background: #0009; display: grid; place-items: center; padding: 1rem; }
.confirm-panel { background: var(--sm-card); color: var(--sm-ink); border: 1px solid var(--sm-line); padding: 1.5rem; border-radius: 24px; box-shadow: 0 2px 12px rgba(0,0,0,.06); width: min(100%, 42rem); max-height: 90vh; overflow-y: auto; font-size: max(20px, 1rem); }
button { min-width: 48px; min-height: 48px; font-size: inherit; }
</style>
