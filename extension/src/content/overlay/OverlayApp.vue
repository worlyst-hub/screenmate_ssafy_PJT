<script setup>
import { computed, ref, watch, onMounted, onBeforeUnmount, nextTick } from 'vue'
import { buildEasyView } from '../view/easyView.js'
import { contrastRatio, readableColor } from '../collect/color.js'
import TopBar from './TopBar.vue'
import HomeScreen from './HomeScreen.vue'
import DetailScreen from './DetailScreen.vue'
import CategoryHome from './CategoryHome.vue'
import CategoryScreen from './CategoryScreen.vue'
import { buildCategoryView } from '../view/categoryView.js'
import ConfirmCard from './ConfirmCard.vue'
import { highContrastTheme } from './styles.js'
import { recommendationItems, recommendedCommand } from '../recommend.js'

const props = defineProps({
  model: { type: Object, default: undefined },
  meta: { type: Object, default: undefined },
  interests: { type: Object, default: undefined },
  settings: { type: Object, default: null },
  onClose: { type: Function, required: true },
  runCommand: { type: Function, required: true },
})
const root = ref(null)
const scale = ref(1)
// 서버 설정 변경 때만 배율을 맞춘다. 탭의 가−/가+ 조작은 저장하지 않는다.
watch(() => props.settings, settings => {
  const value = Number(settings?.font_scale ?? 1)
  scale.value = Number.isFinite(value) ? Math.min(2, Math.max(1, value)) : 1
}, { immediate: true })
// 번호 표시 화면은 아직 없으므로 선호값을 보관하고 쉬운 화면을 표시한다.
const defaultMode = computed(() => props.settings?.default_mode === 'badge' ? 'badge' : 'easy')
const width = ref(1280)
const screen = ref('home')
const expanded = ref({})
const positions = new Map()
let observer
let disconnectControls
let statusTimer
const status = ref('')
const confirmation = ref(null)
const size = computed(() => width.value / scale.value >= 1000 ? 'wide' : width.value / scale.value >= 650 ? 'mid' : 'narrow')
// T-27: 카테고리 먼저 보여 주는 화면. 알림이 떠 있으면 null이고 기존 화면을 쓴다.
const catPath = ref([])
const catPages = ref({})
const categoryView = computed(() => props.model && props.meta
  ? buildCategoryView(props.model, props.meta, {
    interests: props.interests ?? props.meta.interests ?? null, recommendations: recommendationItems.value,
    path: catPath.value, pages: catPages.value, expanded: expanded.value,
  }) : null)
const view = computed(() => {
  if (!props.model || !props.meta) return null
  return buildEasyView(props.model, props.meta, { screen: screen.value, expanded: expanded.value })
})
const emptyHome = computed(() => {
  if (!view.value || view.value.screen !== 'home' || categoryView.value || recommendationItems.value.length) return false
  const home = view.value.home
  return !home.dialog && !home.summary && !home.search
    && ![home.info, home.shortcuts, home.cards, home.accounts].some(items => items.length)
})
const theme = computed(() => {
  if (props.settings?.high_contrast) return { ...highContrastTheme, '--sm-scale': scale.value }
  const palette = props.meta?.palette ?? { page: '#f7f7f8', card: '#ffffff', ink: '#2c2e33', accent: props.meta?.siteColor ?? '#17337a', accent2: '#17337a' }
  const ink = '#1F2328'
  const accentInk = readableColor(ink, [palette.accent])
  return {
    '--sm-scale': scale.value, '--sm-page': '#F3F4F6', '--sm-card': '#ffffff',
    '--sm-ink': ink, '--sm-accent': palette.accent,
    '--sm-link': '#1D5FD0',
    '--sm-accent-text': contrastRatio(palette.accent, accentInk) >= contrastRatio(palette.accent, '#ffffff') ? accentInk : '#ffffff',
    '--sm-accent-soft': `color-mix(in srgb, ${palette.accent} 16%, #ffffff)`,
  }
})
const address = computed(() => props.meta?.pageUrl ?? props.model?.url)
watch(address, (value, previous) => {
  if (value === previous) return
  screen.value = 'home'
  expanded.value = {}
  catPath.value = []
  catPages.value = {}
  positions.clear()
})
// 재수집 뒤 고른 카테고리가 사라졌으면 처음 화면으로 돌아간다.
watch(categoryView, value => {
  if (value && catPath.value.length && value.screen === 'categories') catPath.value = []
})
watch(view, value => {
  if (value?.screen === 'home' && screen.value !== 'home') screen.value = 'home'
})
watch(size, value => {
  const overlay = root.value?.closest('.sm-overlay')
  if (overlay) overlay.dataset.size = value
}, { flush: 'post' })
onMounted(() => {
  disconnectControls = props.runCommand.connect?.({
    resolveNumber: async (no, action) => {
      if (categoryView.value) return resolveCategoryNumber(no, action)
      const numbers = view.value?.numbers
      const item = numbers?.find(item => item.no === no)
      if (!item) return undefined
      if (['action', 'tab'].includes(item.kind)) return item.target
      if (action !== 'OPEN') return undefined
      if (item.kind === 'card' || item.kind === 'back') {
        await select(item.kind === 'back' ? 'home' : item.target)
        return true
      }
      if (item.kind === 'search') {
        const input = root.value.querySelector('.sm-page-search input')
        input?.focus()
        if (input?.value.trim()) return { action: 'SEARCH', input: item.target, query: input.value }
        return true
      }
      if (item.kind === 'expand' || item.kind === 'others') {
        expanded.value[item.target] = item.kind === 'others' ? !expanded.value[item.target] : true
        await nextTick()
        return true
      }
      return undefined
    },
    backToHome: async () => {
      if (categoryView.value) {
        if (!catPath.value.length) return false
        await goBack()
        return true
      }
      if (view.value?.screen !== 'detail') return false
      await select('home')
      return true
    },
    zoom: direction => changeScale(direction === 'in' ? 0.2 : -0.2),
    showResult: (result, accept) => {
      clearTimeout(statusTimer)
      status.value = result.message
      confirmation.value = result.needsConfirm ? { message: result.message, accept } : null
      statusTimer = setTimeout(() => { status.value = '' }, 3000)
    },
  })
  const overlay = root.value.closest('.sm-overlay')
  if (overlay) overlay.dataset.size = size.value
  if (typeof ResizeObserver !== 'undefined') {
    observer = new ResizeObserver(entries => {
      width.value = entries[0].borderBoxSize?.[0]?.inlineSize || entries[0].contentRect.width
    })
    observer.observe(overlay ?? root.value)
  }
})
onBeforeUnmount(() => {
  observer?.disconnect()
  disconnectControls?.()
  clearTimeout(statusTimer)
})
async function acceptConfirmation() {
  const pending = confirmation.value
  confirmation.value = null
  await pending?.accept?.()
}
async function select(key) {
  const container = root.value.closest('.sm-overlay') ?? root.value
  const currentKey = typeof screen.value === 'object' ? screen.value.section : 'home'
  const active = root.value.getRootNode().activeElement
  positions.set(currentKey, { top: container.scrollTop, label: active?.getAttribute('aria-label') })
  screen.value = key === 'home' ? 'home' : { section: key }
  await nextTick()
  const saved = positions.get(key)
  const focus = saved?.label ? [...root.value.querySelectorAll('[aria-label]')].find(el => el.getAttribute('aria-label') === saved.label)
    : root.value.querySelector('.sm-detail-heading h2')
  focus?.focus({ preventScroll: true })
  container.scrollTop = saved?.top ?? 0
}
function changeScale(direction) {
  scale.value = Math.min(2, Math.max(1, Math.round((scale.value + direction) * 10) / 10))
}
const openAction = id => props.runCommand({ action: 'OPEN', target: id })

// 카테고리 화면 이동
function findCard(key) {
  const value = categoryView.value
  return [...(value?.cards ?? []), ...(value?.carousel ?? [])].find(card => card.key === key)
}
async function focusScreen() {
  await nextTick()
  const container = root.value?.closest('.sm-overlay') ?? root.value
  if (container) container.scrollTop = 0
  root.value?.querySelector('.sm-cat-head h2, .sm-cat-card')?.focus({ preventScroll: true })
}
async function chooseCategory(key) {
  const card = findCard(key)
  catPath.value = [...catPath.value, key]
  // 아직 내용이 없는 탭 카테고리는 원래 화면의 탭을 눌러 불러온다(재수집되면 내용이 채워진다).
  if (card?.needsOpen && card.tabId) props.runCommand({ action: 'OPEN', target: card.tabId })
  await focusScreen()
}
async function chooseChip(key) {
  catPath.value = []
  await chooseCategory(key)
}
async function goBack() {
  catPath.value = catPath.value.slice(0, -1)
  await focusScreen()
}
function choose(card) {
  if ('items' in card || card.needsOpen) return chooseCategory(card.key)
  return card.recommended ? props.runCommand(recommendedCommand(card.id)) : openAction(card.id)
}
function nextPage(key) {
  catPages.value = { ...catPages.value, [key]: (catPages.value[key] ?? 0) + 1 >= (categoryView.value?.pageCount ?? 1) ? 0 : (catPages.value[key] ?? 0) + 1 }
}
async function resolveCategoryNumber(no, action) {
  const item = categoryView.value.numbers.find(entry => entry.no === no)
  if (!item) return undefined
  if (item.kind === 'action') return item.target
  if (action !== 'OPEN') return undefined
  if (item.kind === 'card') await chooseCategory(item.target)
  else if (item.kind === 'back') await goBack()
  else if (item.kind === 'page') nextPage(item.target)
  else if (item.kind === 'expand') expanded.value[item.target] = true
  else if (item.kind === 'search') {
    const input = root.value.querySelector('.sm-page-search input')
    input?.focus()
    if (input?.value.trim()) return { action: 'SEARCH', input: item.target, query: input.value }
  }
  await nextTick()
  return true
}
const readPage = () => props.runCommand({ action: 'SUMMARIZE' })
const readAction = id => props.runCommand({ action: 'READ', target: id })
</script>

<template>
  <div ref="root" class="sm-easy" :class="{ 'sm-high-contrast': settings?.high_contrast }" :data-default-mode="defaultMode" :data-size="size" :style="theme">
    <TopBar :site-name="view?.header.siteName || '페이지 안내'" :site-address="meta?.host" :scale="scale" @resize="changeScale" @read="readPage" @close="onClose" />
    <p v-if="status" class="sm-command-status" role="status">{{ status }}</p>
    <ConfirmCard v-if="confirmation" :message="confirmation.message" @accept="acceptConfirmation" @cancel="confirmation = null" />
    <div class="sm-content">
      <p v-if="model === undefined" role="status">페이지를 읽고 있어요</p>
      <p v-else-if="!view" role="status">이 페이지는 아직 읽지 못했어요</p>
      <section v-else-if="emptyHome" class="sm-widget sm-empty" aria-labelledby="sm-empty-title">
        <div role="status">
          <h2 id="sm-empty-title">이 화면은 쉽게 정리하지 못했어요</h2>
          <p>이 사이트는 화면을 바꿔 그려서 내용을 읽지 못했어요. 원래 화면에서 이용해 주세요.</p>
        </div>
        <button type="button" aria-label="1 원래 화면으로" @click="onClose">
          <span class="sm-action-no" aria-hidden="true">1</span>
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M20 12H4m6-6-6 6 6 6" /></svg>
          원래 화면으로
        </button>
      </section>
      <CategoryHome v-else-if="categoryView && categoryView.screen === 'categories'" :view="categoryView" @choose="choose" @command="runCommand" @read="readPage" @open="openAction" />
      <CategoryScreen v-else-if="categoryView" :view="categoryView" @back="goBack" @choose="choose" @chip="chooseChip" @open="openAction" @read="readAction" @expand="expanded[$event] = true" @page="nextPage" />
      <HomeScreen v-else-if="view.screen === 'home'" :home="view.home" @open="openAction" @read="readPage" @command="runCommand" @select="select" @hidden="onClose" />
      <DetailScreen v-else :detail="view.detail" @back="select('home')" @select="select" @open="openAction" @read="readAction" @expand="expanded[$event] = true" />
    </div>
  </div>
</template>
