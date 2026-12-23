<script setup>
import { computed, ref, shallowRef, watch, onMounted, onBeforeUnmount, nextTick } from 'vue'
import { buildEasyView, longGroup } from '../view/easyView.js'
import { contrastRatio, readableColor } from '../collect/color.js'
import TopBar from './TopBar.vue'
import HomeScreen from './HomeScreen.vue'
import DetailScreen from './DetailScreen.vue'
import WidgetScreen from './WidgetScreen.vue'
import { buildWidgetView, widgetCardKey } from '../view/widgetView.js'
import ConfirmCard from './ConfirmCard.vue'
import { highContrastTheme } from './styles.js'
import { recommendationItems } from '../recommend.js'

const props = defineProps({
  model: { type: Object, default: undefined },
  meta: { type: Object, default: undefined },
  interests: { type: Object, default: undefined },
  settings: { type: Object, default: null },
  onClose: { type: Function, required: true },
  runCommand: { type: Function, required: true },
})
const snapshot = shallowRef({ model: props.model, meta: props.meta })
const selectedTabs = ref({})
let refreshRequested = false
watch(() => [props.model, props.meta], () => {
  const old = snapshot.value
  const addressChanged = (props.meta?.pageUrl ?? props.model?.url) !== (old.meta?.pageUrl ?? old.model?.url)
  if (props.model === undefined || old.model === undefined || addressChanged || refreshRequested
    || props.meta?.revision !== old.meta?.revision) {
    snapshot.value = { model: props.model, meta: props.meta }
    if (props.model !== undefined) refreshRequested = false
    selectedTabs.value = {}
  }
})
const model = computed(() => snapshot.value.model)
const meta = computed(() => snapshot.value.meta)
function refresh() {
  refreshRequested = true
  resetRank()
  props.runCommand.refresh?.()
}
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
// 실시간 순위 줄 수: 넓은 화면에서 오른쪽 칸 높이가 왼쪽 기사 목록과 맞도록 잰다(좁으면 5줄).
const rankLimit = ref(5)
let rankLocked = false
const rankLockEvents = ['pointerdown', 'keydown', 'click', 'input']
// 조작 뒤 이미지 로딩이나 재수집으로 뒤쪽 버튼 번호가 밀리지 않게 한다.
function lockRank() { rankLocked = true }
function resetRank() {
  rankLocked = false
  void nextTick(fitRank)
}
function fitRank() {
  if (rankLocked) return
  const main = root.value?.querySelector('.sm-widget-main > .sm-widget')
  const rank = root.value?.querySelector('.sm-widget-side > .sm-rank')
  const list = rank?.querySelector('.sm-rank-list')
  const total = widgetView.value?.side.find(widget => widget.kind === 'rank')?.total ?? 0
  if (size.value !== 'wide' || !main?.lastElementChild || !list?.children.length || total <= 1) {
    if (size.value !== 'wide' && rankLimit.value !== 5) rankLimit.value = 5
    return
  }
  const listBox = list.getBoundingClientRect()
  const line = (listBox.height + 10) / list.children.length
  if (!line) return
  // 왼쪽: 기사 목록 내용이 끝나는 곳(+카드 아래 여백). 오른쪽: 순위 칸이 늘어난 만큼을 뺀 열 내용 끝(아래 내 계정 칸 포함).
  const pad = el => parseFloat(getComputedStyle(el).paddingBottom) || 0
  const rankBox = rank.getBoundingClientRect()
  const rankFree = Math.max(0, rankBox.bottom - pad(rank) - listBox.bottom)
  const sideEnd = rank.parentElement.lastElementChild.getBoundingClientRect().bottom - rankFree
  const diff = main.lastElementChild.getBoundingClientRect().bottom + pad(main) - sideEnd
  // 조금 모자라는 정도(8px 이하)는 그대로 두어 줄 수가 번갈아 바뀌지 않게 한다.
  const delta = diff >= 0 ? Math.floor(diff / line) : diff < -8 ? -Math.ceil(-diff / line) : 0
  const next = Math.max(3, Math.min(10, total, rankLimit.value + delta))
  if (next !== rankLimit.value) rankLimit.value = next
}
const widgetView = computed(() => model.value && meta.value
  ? buildWidgetView(model.value, meta.value, {
    interests: props.interests ?? meta.value.interests ?? null, expanded: expanded.value, selectedTabs: selectedTabs.value,
    recommendations: recommendationItems.value, rankLimit: rankLimit.value,
  }) : null)
const view = computed(() => {
  if (!model.value || !meta.value) return null
  const easy = buildEasyView(model.value, meta.value, { screen: screen.value, expanded: expanded.value })
  const extra = typeof screen.value === 'object'
    && widgetView.value?.extraCategories.find(category => category.key === screen.value.section)
  if (!extra) return easy
  let number = 1
  const numbers = [{ no: 0, kind: 'back', target: 'home' }]
  const tabs = extra.tabs.map(tab => {
    const no = number++
    numbers.push({ no, kind: 'tab', target: tab.id })
    return { ...tab, no }
  })
  let hiddenCount = 0
  const groups = extra.groups.map(group => {
    const shown = expanded.value[extra.key] ? group.actions : group.actions.slice(0, 9)
    hiddenCount += group.actions.length - shown.length
    return { ...group, kind: longGroup(group) ? 'articles' : group.kind, actions: shown.map(action => {
      const no = number++
      numbers.push({ no, kind: 'action', target: action.id })
      return { ...action, no }
    }) }
  })
  return { ...easy, screen: 'detail', numbers, detail: { ...extra, tabs, groups, hiddenCount } }
})
const emptyHome = computed(() => {
  if (!view.value || view.value.screen !== 'home' || widgetView.value || recommendationItems.value.length) return false
  const home = view.value.home
  return !home.dialog && !home.summary && !home.search
    && ![home.info, home.shortcuts, home.cards, home.accounts].some(items => items.length)
})
const theme = computed(() => {
  if (props.settings?.high_contrast) return { ...highContrastTheme, '--sm-scale': scale.value }
  const palette = { accent: '#1F2328' }
  const ink = '#1F2328'
  const accentInk = readableColor(ink, [palette.accent])
  return {
    '--sm-scale': scale.value, '--sm-page': '#F5F5F7', '--sm-card': '#ffffff',
    '--sm-ink': ink, '--sm-accent': palette.accent,
    '--sm-link': '#1D5FD0',
    '--sm-accent-text': contrastRatio(palette.accent, accentInk) >= contrastRatio(palette.accent, '#ffffff') ? accentInk : '#ffffff',
    '--sm-accent-soft': `color-mix(in srgb, ${palette.accent} 16%, #ffffff)`,
  }
})
const address = computed(() => meta.value?.pageUrl ?? model.value?.url)
watch(address, (value, previous) => {
  if (value === previous) return
  resetRank()
  screen.value = 'home'
  expanded.value = {}
  positions.clear()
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
      const numbers = view.value?.screen === 'home' && widgetView.value ? widgetView.value.numbers : view.value?.numbers
      const item = numbers?.find(item => item.no === no)
      if (!item) return undefined
      lockRank()
      if (['action', 'tab'].includes(item.kind)) {
        if (action === 'OPEN' && selectCachedTab(item.target)) return true
        return item.target
      }
      if (action !== 'OPEN') return undefined
      if (item.kind === 'card' || item.kind === 'back') {
        await select(item.kind === 'back' ? 'home' : item.target)
        return true
      }
      if (item.kind === 'search') {
        const input = root.value.querySelector('.sm-page-search input')
        input?.focus()
        if (input?.value.trim()) {
          const query = input.value.trim()
          input.value = ''
          input.dispatchEvent(new input.ownerDocument.defaultView.Event('input', { bubbles: true }))
          return { action: 'SEARCH', input: item.target, query }
        }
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
  for (const event of rankLockEvents) root.value.addEventListener(event, lockRank, true)
  // 기사 사진이 늦게 뜨면 왼쪽 목록 높이가 바뀌므로 순위 줄 수를 다시 잰다.
  root.value.addEventListener('load', () => nextTick(fitRank), true)
  if (typeof ResizeObserver !== 'undefined') {
    observer = new ResizeObserver(entries => {
      width.value = entries[0].borderBoxSize?.[0]?.inlineSize || entries[0].contentRect.width
    })
    observer.observe(overlay ?? root.value)
  }
})
watch([width, scale], resetRank, { flush: 'post' })
watch([() => meta.value, rankLimit, screen], () => nextTick(fitRank), { flush: 'post' })
onBeforeUnmount(() => {
  for (const event of rankLockEvents) root.value?.removeEventListener(event, lockRank, true)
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
function selectCachedTab(id) {
  if (!Object.hasOwn(meta.value?.tabItems ?? {}, id)) return false
  const widget = widgetView.value?.main.find(item => item.tabIds.includes(id))
    ?? meta.value.widgets?.find(item => item.kind === 'list' && item.tabIds?.includes(id))
  if (!widget) return false
  const main = widgetView.value?.main.includes(widget)
  selectedTabs.value[main ? widget.key : widgetCardKey(widget)] = id
  if (main) screen.value = 'home'
  return true
}
const openAction = id => {
  if (selectCachedTab(id)) return
  return props.runCommand({ action: 'OPEN', target: id })
}
const readPage = () => props.runCommand({ action: 'SUMMARIZE' })
const readAction = id => props.runCommand({ action: 'READ', target: id })
</script>

<template>
  <div ref="root" class="sm-easy" :class="{ 'sm-high-contrast': settings?.high_contrast }" :data-default-mode="defaultMode" :data-size="size" :style="theme">
    <TopBar :site-name="view?.header.siteName || '페이지 안내'" :site-address="meta?.host" :scale="scale" @resize="changeScale" @refresh="refresh" @read="readPage" @close="onClose" />
    <ConfirmCard v-if="confirmation" :message="confirmation.message" @accept="acceptConfirmation" @cancel="confirmation = null" />
    <div class="sm-content">
      <p v-if="model === undefined" role="status">불러오는 중이에요</p>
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
      <WidgetScreen v-else-if="widgetView && view.screen === 'home'" :view="widgetView" @open="openAction" @command="runCommand" @select="select" @expand="expanded[$event] = true" @others="expanded.others = !expanded.others" />
      <HomeScreen v-else-if="view.screen === 'home'" :home="view.home" @open="openAction" @read="readPage" @command="runCommand" @select="select" @hidden="onClose" />
      <DetailScreen v-else :detail="view.detail" @back="select('home')" @select="select" @open="openAction" @read="readAction" @expand="expanded[$event] = true" />
    </div>
    <div class="sm-status-layer"><p v-if="status" class="sm-command-status" role="status">{{ status }}</p></div>
  </div>
</template>
