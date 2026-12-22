<!-- docs/web-pages.md 4-5 · T-13 -->
<script setup>
import CommandHistory from "../components/CommandHistory.vue"
import PhoneHistory from "../components/PhoneHistory.vue"
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { onBeforeRouteLeave, useRoute, useRouter } from 'vue-router'
import { getSettings, saveSettings } from '../api/community.js'
import { getActionLogs, getInterests, saveInterests } from '../api/recommend.js'
import { notifySettingsUpdated } from '../extension.js'
import { useUiStore } from '../stores/ui.js'
import ConfirmDialog from '../components/ConfirmDialog.vue'
import FieldErrors from '../components/FieldErrors.vue'

const DEFAULTS = Object.freeze({
  font_scale: 1.0, high_contrast: false, tts_rate: 1.0, auto_read: false, default_mode: 'easy',
  menu_side: 'right', menu_open: false, menu_buttons: [], phone_enabled: false,
})
// api/community.js의 이름표와 같은 순서·이름 (SKETCH 2-5)
const MENU_BUTTONS = [
  { id: 'voice', label: '질문하기 · 말하기' },
  { id: 'summary', label: '요약 듣기' },
  { id: 'easy', label: '쉬운 화면' },
  { id: 'font', label: '글자 크게' },
  { id: 'phone', label: '폰으로 말하기' },
]
const TABS = [
  { id: 'view', label: '보기·듣기' },
  { id: 'menu', label: '메뉴·폰 연결' },
  { id: 'interests', label: '관심사' },
  { id: 'logs', label: '내 이용 기록' },
]
const PERIODS = [{ value: 'today', label: '오늘' }, { value: 'week', label: '이번 주' }, { value: 'all', label: '전체' }]

const route = useRoute()
const router = useRouter()
const ui = useUiStore()

const loading = ref(true)
const loadError = ref('')
const saving = ref(false)
const status = ref(route.query.welcome ? '가입했어요. 글자 크기부터 골라 볼까요?' : '')
const showInstallLink = ref(false)
const errors = ref({})
const saved = ref(null)
const form = ref(null)
// 메뉴 버튼: 전체 순서(order)와 보일 것(shown)을 따로 들고, 저장할 때 합친다
const order = ref(MENU_BUTTONS.map((button) => button.id))
const shown = ref(new Set(order.value))
const tab = ref('view')
const tabButtons = ref([])
const resetOpen = ref(false)
const leaveOpen = ref(false)
const interest = ref(null)
const savedInterest = ref(null)
const interestLoading = ref(false)
const interestSaving = ref(false)
const interestError = ref('')
const interestStatus = ref('')
const showInterestInstallLink = ref(false)
const period = ref('all')
const logs = ref(null)
const logsLoading = ref(false)
const logsError = ref('')
let logsRequest = 0
let pendingLeave = null
let leaving = false

const clone = (value) => JSON.parse(JSON.stringify(value))
const menuButtons = () => order.value.filter((id) => shown.value.has(id))
const payload = () => ({ ...form.value, menu_buttons: menuButtons() })
const settingsDirty = computed(() => form.value && saved.value
  && JSON.stringify(payload()) !== JSON.stringify(saved.value))
const interestPayload = () => ({ mode: interest.value.mode, topics: [...interest.value.topics], pinned: [...interest.value.pinned] })
const interestsDirty = computed(() => interest.value && savedInterest.value
  && JSON.stringify(interestPayload()) !== JSON.stringify(savedInterest.value))
const dirty = computed(() => settingsDirty.value || interestsDirty.value)
const topicName = (topic) => interest.value?.choices.find((choice) => choice.value === topic)?.label ?? topic
const currentTopics = computed(() => interest.value?.topics.map(topicName).join(' · ') || '아직 없어요')
const largestTopicCount = computed(() => Math.max(1, ...(logs.value?.topics.map((item) => item.count) ?? [])))
const logDate = (value) => new Intl.DateTimeFormat('ko-KR', { dateStyle: 'short', timeStyle: 'short' }).format(new Date(value))

function fillInterest(data) {
  interest.value = clone(data)
  savedInterest.value = interestPayload()
}
async function loadInterests() {
  interestLoading.value = true
  interestError.value = ''
  try {
    const { data } = await getInterests()
    fillInterest(data)
  } catch {
    interestError.value = '관심사를 불러오지 못했어요. 다시 시도해 주세요.'
  } finally {
    interestLoading.value = false
  }
}
function toggleTopic(topic) {
  interestStatus.value = ''
  const topics = interest.value.topics
  if (topics.includes(topic)) {
    interest.value.topics = topics.filter((value) => value !== topic)
    interest.value.pinned = interest.value.pinned.filter((value) => value !== topic)
  } else if (topics.length < 5) topics.push(topic)
  else interestStatus.value = '관심사는 최대 5개까지 고를 수 있어요.'
}
function togglePin(topic) {
  const pinned = interest.value.pinned
  interest.value.pinned = pinned.includes(topic) ? pinned.filter((value) => value !== topic) : [...pinned, topic]
}
async function saveInterestSelection(undo = false) {
  if (interestSaving.value) return
  interestSaving.value = true
  interestError.value = ''
  interestStatus.value = ''
  showInterestInstallLink.value = false
  // 되돌린 직후 자동 계산으로 다시 바뀌지 않도록 직접 고르기로 복원한다.
  const next = undo ? {
    mode: 'manual', topics: [...interest.value.previous_topics],
    pinned: interest.value.pinned.filter((topic) => interest.value.previous_topics.includes(topic)),
  } : interestPayload()
  try {
    const { data } = await saveInterests(next)
    fillInterest(data)
    const result = await notifySettingsUpdated()
    showInterestInstallLink.value = !result.ok
    const savedMessage = undo ? '이전 관심사로 되돌리고 직접 고르기로 저장했어요.' : '관심사를 저장했어요.'
    interestStatus.value = `${savedMessage} ${extensionStatus(result)}`
  } catch (cause) {
    interestError.value = cause.response?.status === 400
      ? '관심사는 고정한 주제를 포함해 최대 5개까지 골라 주세요.'
      : '관심사를 저장하지 못했어요. 잠시 뒤 다시 해 주세요.'
  } finally {
    interestSaving.value = false
  }
}
async function loadLogs() {
  const request = ++logsRequest
  logsLoading.value = true
  logsError.value = ''
  try {
    const { data } = await getActionLogs(period.value)
    if (request === logsRequest) logs.value = data
  } catch {
    if (request === logsRequest) logsError.value = '이용 기록을 불러오지 못했어요. 다시 시도해 주세요.'
  } finally {
    if (request === logsRequest) logsLoading.value = false
  }
}
watch(tab, (value) => {
  if (value === 'interests' && !interest.value && !interestLoading.value) loadInterests()
  if (value === 'logs' && !logs.value && !logsLoading.value) loadLogs()
})
watch(period, loadLogs)

function fill(settings) {
  form.value = clone({ ...DEFAULTS, ...settings })
  const chosen = (settings.menu_buttons ?? []).filter((id) => MENU_BUTTONS.some((button) => button.id === id))
  // 비어 있으면 "기본 순서" = 전부 보임
  order.value = [...chosen, ...MENU_BUTTONS.map((button) => button.id).filter((id) => !chosen.includes(id))]
  shown.value = new Set(chosen.length ? chosen : order.value)
}

async function load() {
  loading.value = true
  loadError.value = ''
  try {
    const { data } = await getSettings()
    fill(data)
    saved.value = payload()
  } catch {
    loadError.value = '설정을 불러오지 못했어요. 다시 시도해 주세요.'
  } finally {
    loading.value = false
  }
}

const round = (value) => Math.round(value * 10) / 10
function changeFont(step) {
  form.value.font_scale = round(Math.min(2, Math.max(1, form.value.font_scale + step)))
}
function moveButton(id, step) {
  const index = order.value.indexOf(id)
  const target = index + step
  if (target < 0 || target >= order.value.length) return
  const next = [...order.value]
  ;[next[index], next[target]] = [next[target], next[index]]
  order.value = next
}
function togglePhone() {
  form.value.phone_enabled = !form.value.phone_enabled
  if (form.value.phone_enabled) shown.value.add('phone')
}
function toggleButton(id) {
  const next = new Set(shown.value)
  if (next.has(id)) next.delete(id)
  else next.add(id)
  if (![...next].some(key => key !== 'phone')) {
    errors.value.menu_buttons = ['휴대폰 외에 버튼을 하나 이상 선택해 주세요.']
    return
  }
  delete errors.value.menu_buttons
  if (id === 'phone') form.value.phone_enabled = next.has('phone')
  shown.value = next
}

async function save() {
  if (saving.value) return
  saving.value = true
  errors.value = {}
  status.value = ''
  showInstallLink.value = false
  try {
    const { data } = await saveSettings(payload())
    fill(data)
    saved.value = payload()
    ui.setHighContrast(data.high_contrast)
    const result = await notifySettingsUpdated()
    showInstallLink.value = !result.ok
    status.value = `저장했어요. ${extensionStatus(result)}`
  } catch (cause) {
    errors.value = cause.response?.status === 400 ? cause.response.data : {}
    status.value = cause.response?.status === 400 ? '고칠 곳이 있어요. 빨간 글씨를 확인해 주세요.' : '저장하지 못했어요. 잠시 뒤 다시 해 주세요.'
  } finally {
    saving.value = false
  }
}

function extensionStatus(result) {
  if (!result.ok) return '확장 프로그램이 설치돼 있지 않거나 꺼져 있어요.'
  return result.signedIn ? '확장 프로그램에도 반영했어요.' : '확장 프로그램에 다시 로그인하려면 로그아웃 후 들어가 주세요.'
}

function resetToDefaults() {
  fill(DEFAULTS)
  resetOpen.value = false
  status.value = '처음 값으로 바꿨어요. 저장하기를 눌러야 적용돼요.'
}

function onTabKey(event, index) {
  const moves = { ArrowRight: 1, ArrowLeft: -1, Home: -index, End: TABS.length - 1 - index }
  if (!(event.key in moves)) return
  event.preventDefault()
  const next = (index + moves[event.key] + TABS.length) % TABS.length
  tab.value = TABS[next].id
  nextTick(() => tabButtons.value[next]?.focus())
}

onBeforeRouteLeave((to) => {
  if (leaving || !dirty.value) return true
  pendingLeave = to.fullPath
  leaveOpen.value = true
  return false
})
async function leaveAnyway() {
  leaveOpen.value = false
  leaving = true
  await router.push(pendingLeave)
}
const beforeUnload = (event) => { if (dirty.value) { event.preventDefault(); event.returnValue = '' } }
onMounted(() => { window.addEventListener('beforeunload', beforeUnload); load() })
onBeforeUnmount(() => window.removeEventListener('beforeunload', beforeUnload))
</script>

<template>
  <section class="settings-page">
    <h1>내 설정</h1>
    <p>바꾼 뒤 <strong>저장하기</strong>를 누르면 확장 프로그램에도 반영돼요.</p>

    <p v-if="status" class="alert alert-info" role="status">{{ status }}</p>
    <RouterLink v-if="showInstallLink" to="/install" aria-label="확장 프로그램 설치 안내">설치 안내</RouterLink>
    <div v-if="loading" role="status">설정을 불러오는 중이에요…</div>
    <div v-else-if="loadError" role="alert">
      <p>{{ loadError }}</p>
      <button type="button" class="btn btn-outline-dark" aria-label="다시 불러오기" @click="load">다시 불러오기</button>
    </div>

    <template v-else>
      <div class="settings-tabs" role="tablist" aria-label="설정 종류">
        <button v-for="(item, index) in TABS" :id="`tab-${item.id}`" :key="item.id" ref="tabButtons" type="button" role="tab"
          :aria-selected="tab === item.id" :aria-controls="`panel-${item.id}`" :tabindex="tab === item.id ? 0 : -1"
          :aria-label="`${item.label}`" @click="tab = item.id" @keydown="onTabKey($event, index)">
          {{ item.label }}
        </button>
      </div>

      <!-- 1 보기·듣기 -->
      <div v-show="tab === 'view'" id="panel-view" role="tabpanel" aria-labelledby="tab-view" class="settings-panel view-layout">
        <div class="setting-rows">
        <fieldset>
          <legend>단축키 Alt+S로 열 화면</legend>
          <div class="row-controls">
            <button v-for="mode in ['easy', 'badge']" :key="mode" type="button" class="btn btn-outline-dark"
              :aria-pressed="form.default_mode === mode" @click="form.default_mode = mode">
              {{ mode === 'easy' ? '쉬운 화면' : '원래 화면에 번호 표시' }}
            </button>
          </div>
        </fieldset>
        <fieldset>
          <legend>글자 크기</legend>
          <div class="row-controls">
            <button type="button" class="btn btn-outline-dark" aria-label="글자 작게" :disabled="form.font_scale <= 1" @click="changeFont(-0.1)">작게</button>
            <div class="range-value"><input v-model.number="form.font_scale" type="range" min="1" max="2" step="0.1" aria-label="글자 크기 배율" aria-describedby="error-font" /><output aria-live="polite">{{ form.font_scale.toFixed(1) }}배</output></div>
            <button type="button" class="btn btn-outline-dark" aria-label="글자 크게" :disabled="form.font_scale >= 2" @click="changeFont(0.1)">크게</button>
          </div>
          <FieldErrors id="error-font" :errors="errors.font_scale" />
        </fieldset>

        <fieldset>
          <legend>고대비 (검은 바탕에 흰 글씨)</legend>
          <button type="button" class="switch-button" role="switch" :aria-checked="form.high_contrast" aria-label="고대비" @click="form.high_contrast = !form.high_contrast">
            <span class="switch-track" aria-hidden="true"><span /></span><span>{{ form.high_contrast ? '켜짐' : '꺼짐' }}</span>
          </button>
        </fieldset>

        <fieldset>
          <legend>읽기 속도 <span class="hint">(소리는 확장 프로그램이 읽어 줘요)</span></legend>
          <div class="row-controls">
            <button type="button" class="btn btn-outline-dark" aria-label="읽기 느리게" :disabled="form.tts_rate <= 0.5" @click="form.tts_rate = round(Math.max(0.5, form.tts_rate - 0.1))">느리게</button>
            <div class="range-value"><input v-model.number="form.tts_rate" type="range" min="0.5" max="2" step="0.1" aria-label="읽기 속도 배율" aria-describedby="error-rate" /><output aria-live="polite">{{ Number(form.tts_rate).toFixed(1) }}배</output></div>
            <button type="button" class="btn btn-outline-dark" aria-label="읽기 빠르게" :disabled="form.tts_rate >= 2" @click="form.tts_rate = round(Math.min(2, form.tts_rate + 0.1))">빠르게</button>
          </div>
          <FieldErrors id="error-rate" :errors="errors.tts_rate" />
        </fieldset>

        <fieldset>
          <legend>페이지를 열면 앞부분 자동 읽기 (기기 한국어 음성 필요)</legend>
          <button type="button" class="switch-button" role="switch" :aria-checked="form.auto_read" aria-label="자동 읽기" @click="form.auto_read = !form.auto_read">
            <span class="switch-track" aria-hidden="true"><span /></span><span>{{ form.auto_read ? '켜짐' : '꺼짐' }}</span>
          </button>
        </fieldset>
        </div>
        <aside class="settings-preview card" aria-labelledby="preview-title">
          <h2 id="preview-title">미리보기</h2><p class="hint">지금 고른 크기와 색이에요.</p>
          <div class="preview-screen" :class="{ 'preview-high': form.high_contrast }" :style="{ fontSize: `${20 * form.font_scale}px` }" role="img" :aria-label="`글자 ${form.font_scale.toFixed(1)}배, 고대비 ${form.high_contrast ? '켬' : '끔'} 쉬운 화면 예시`">
            <div class="preview-top">S · 쉬운 화면</div><strong>무엇을 도와드릴까요?</strong><p>오늘도 편하게 이용해 보세요.</p>
            <div class="preview-option"><span class="number-badge">1</span> 📰 소식 보기</div>
            <div class="preview-option"><span class="number-badge">2</span> ⌕ 찾아보기</div>
            <div class="preview-option"><span class="number-badge">3</span> ☎ 도움 받기</div>
          </div>
          <p class="hint mt-3 mb-0">저장하기를 누르면 실제 화면에 적용돼요.</p>
        </aside>
      </div>

      <!-- 2 메뉴·폰 연결 -->
      <div v-show="tab === 'menu'" id="panel-menu" role="tabpanel" aria-labelledby="tab-menu" class="settings-panel">
        <fieldset>
          <legend>메뉴 위치</legend>
          <div class="row-controls">
            <button type="button" class="btn btn-outline-dark" :aria-pressed="form.menu_side === 'left'" aria-label="메뉴 왼쪽" @click="form.menu_side = 'left'">왼쪽</button>
            <button type="button" class="btn btn-outline-dark" :aria-pressed="form.menu_side === 'right'" aria-label="메뉴 오른쪽" @click="form.menu_side = 'right'">오른쪽</button>
          </div>
        </fieldset>

        <fieldset>
          <legend>메뉴를 처음부터 펼쳐 두기</legend>
          <button type="button" class="btn btn-outline-dark toggle" :aria-pressed="form.menu_open" aria-label="메뉴 펼쳐 두기" @click="form.menu_open = !form.menu_open">
            {{ form.menu_open ? '켜짐' : '꺼짐' }}
          </button>
        </fieldset>

        <fieldset>
          <legend>메뉴에 보일 버튼과 순서</legend>
          <ol class="menu-list">
            <li v-for="(id, index) in order" :key="id">
              <label class="menu-check">
                <input type="checkbox" :checked="shown.has(id)" @change="toggleButton(id)">
                <span>{{ MENU_BUTTONS.find((button) => button.id === id).label }}</span>
              </label>
              <span class="menu-move">
                <button type="button" class="btn btn-outline-dark" :disabled="index === 0"
                  :aria-label="`${MENU_BUTTONS.find((button) => button.id === id).label} 위로`" @click="moveButton(id, -1)">위로</button>
                <button type="button" class="btn btn-outline-dark" :disabled="index === order.length - 1"
                  :aria-label="`${MENU_BUTTONS.find((button) => button.id === id).label} 아래로`" @click="moveButton(id, 1)">아래로</button>
              </span>
            </li>
          </ol>
          <FieldErrors id="error-menu" :errors="errors.menu_buttons" />
        </fieldset>

        <fieldset>
          <legend>폰으로 말하기 사용 <span class="hint">(폰 버튼을 선택하고 켜면 QR이 보여요. QR 창을 닫으면 연결이 끊겨요)</span></legend>
          <button type="button" class="btn btn-outline-dark toggle" :aria-pressed="form.phone_enabled" aria-label="폰으로 말하기 사용" @click="togglePhone">
            {{ form.phone_enabled ? '켜짐' : '꺼짐' }}
          </button>
        </fieldset>
      </div>

      <!-- 3 관심사 -->
      <div v-show="tab === 'interests'" id="panel-interests" role="tabpanel" aria-labelledby="tab-interests" class="settings-panel">
        <p v-if="interestLoading" role="status">관심사를 불러오는 중이에요…</p>
        <div v-if="interestError" role="alert">
          <p>{{ interestError }}</p>
          <button v-if="!interest" type="button" class="btn btn-outline-dark" aria-label="관심사 다시 불러오기" @click="loadInterests">다시 불러오기</button>
        </div>
        <p v-if="interestStatus" role="status">{{ interestStatus }}</p>
        <RouterLink v-if="showInterestInstallLink" to="/install" aria-label="확장 프로그램 설치 안내">설치 안내</RouterLink>
        <template v-if="interest">
          <fieldset :disabled="interestSaving">
            <legend>관심사를 고르는 방식</legend>
            <label class="interest-mode">
              <input v-model="interest.mode" type="radio" value="manual" name="interest-mode">
              <span>직접 고르기 <span class="mode-hint">내가 고른 주제를 그대로 유지해요.</span></span>
            </label>
            <label class="interest-mode">
              <input v-model="interest.mode" type="radio" value="auto" name="interest-mode">
              <span>자동으로 맞추기 <span class="mode-hint">최근 30일 이용 기록으로 관심사를 맞춰요.</span></span>
            </label>
          </fieldset>
          <fieldset :disabled="interestSaving">
            <legend>관심 주제 ({{ interest.topics.length }}/5개)</legend>
            <p>최대 5개까지 고를 수 있어요. 고른 주제의 고정을 누르면 자동으로 맞춰도 유지해요.</p>
            <div class="topic-grid">
              <div v-for="choice in interest.choices" :key="choice.value" class="topic-choice">
                <button type="button" class="btn btn-outline-dark" :aria-pressed="interest.topics.includes(choice.value)"
                  :aria-label="`${choice.label}`" @click="toggleTopic(choice.value)">
                  {{ choice.label }}
                </button>
                <button type="button" class="btn btn-outline-dark" :disabled="!interest.topics.includes(choice.value)"
                  :aria-pressed="interest.pinned.includes(choice.value)" :aria-label="`${choice.label} 고정`" @click="togglePin(choice.value)">
                  {{ interest.pinned.includes(choice.value) ? '고정됨' : '고정' }}
                </button>
              </div>
            </div>
          </fieldset>
          <p>지금 관심사: {{ currentTopics }} ({{ interest.mode === 'auto' ? '자동' : '직접' }})</p>
          <p v-if="interest.mode === 'auto' && interestsDirty" class="hint">저장하면 기록에 맞춰 다시 고르며, 고정한 주제는 유지해요.</p>
          <p v-if="interest.reason">{{ interest.reason }}</p>
          <p class="hint">되돌리기를 누르면 이전 관심사로 저장하고 직접 고르기로 바꿔요.</p>
          <div class="row-controls">
            <button type="button" class="btn btn-primary" :disabled="interestSaving" aria-label="관심사 저장" @click="saveInterestSelection()">{{ interestSaving ? '저장하는 중…' : '관심사 저장' }}</button>
            <button type="button" class="btn btn-outline-dark" :disabled="interestSaving || interestsDirty || (!interest.reason && !interest.previous_topics.length)"
              aria-label="이전 관심사로 되돌리기" @click="saveInterestSelection(true)">되돌리기</button>
          </div>
        </template>
      </div>

      <!-- 4 내 이용 기록 -->
      <div v-show="tab === 'logs'" id="panel-logs" role="tabpanel" aria-labelledby="tab-logs" class="settings-panel">
        <fieldset>
          <legend>이용 기록 기간</legend>
          <div class="row-controls">
            <button v-for="item in PERIODS" :key="item.value" type="button" class="btn btn-outline-dark"
              :aria-pressed="period === item.value" :aria-label="`${item.label} 이용 기록`" @click="period = item.value">
              {{ item.label }}
            </button>
            <button type="button" class="btn btn-outline-dark" :disabled="logsLoading" aria-label="이용 기록 새로고침" @click="loadLogs">새로고침</button>
          </div>
        </fieldset>
        <p v-if="logsLoading" role="status">이용 기록을 불러오는 중이에요…</p>
        <p v-else-if="logsError" role="alert">{{ logsError }}</p>
        <template v-else-if="logs">
          <p v-if="!logs.total">확장 프로그램에서 쉬운 화면(Alt+S)을 켜고 버튼을 누르면 여기에 모여요.</p>
          <template v-else>
            <div class="stats-grid">
              <article class="card stat-card"><span>전체 이용</span><strong>{{ logs.total }}<small>회</small></strong></article>
              <article class="card stat-card"><span>추천 기능 이용</span><strong>{{ logs.recommended }}<small>회</small></strong></article>
              <article class="card stat-card"><span>추천 기능 이용 비율</span><strong>{{ Math.round(logs.recommended_ratio * 100) }}<small>%</small></strong></article>
            </div>
            <h2>자주 쓴 기능</h2>
            <div v-for="site in logs.sites" :key="site.domain" class="log-table">
              <table class="table">
                <caption>{{ site.domain }} · 자주 쓴 기능 상위 5개</caption>
                <thead><tr><th scope="col">기능</th><th scope="col">횟수</th></tr></thead>
                <tbody><tr v-for="action in site.actions" :key="action.label"><th scope="row">{{ action.label }}</th><td>{{ action.count }}회</td></tr></tbody>
              </table>
            </div>
            <p>추천한 기능을 누른 비율 {{ Math.round(logs.recommended_ratio * 100) }}% (전체 {{ logs.total }}회 중 {{ logs.recommended }}회)</p>
            <h2>주제별 이용 횟수</h2>
            <p v-if="!logs.topics.length">주제가 있는 기록은 아직 없어요.</p>
            <ul class="topic-counts">
              <li v-for="item in logs.topics" :key="item.topic">
                <span>{{ item.label }} {{ item.count }}회</span>
                <div class="count-track" aria-hidden="true"><div :style="{ width: `${item.count / largestTopicCount * 100}%` }"></div></div>
              </li>
            </ul>
            <h2>최근 이용 기록 (최대 20개)</h2>
            <ol class="recent-logs">
              <li v-for="item in logs.recent" :key="item.id">
                <strong>{{ item.action_label }}</strong> · {{ item.domain }}
                <span v-if="item.was_recommended"> · 추천한 기능</span>
                <time :datetime="item.clicked_at">{{ logDate(item.clicked_at) }}</time>
              </li>
            </ol>
          </template>
        </template>
        <PhoneHistory v-if="tab === 'logs'" />
        <CommandHistory v-if="tab === 'logs'" />
      </div>

      <div v-show="tab === 'view' || tab === 'menu'" class="settings-actions">
        <button type="button" class="btn btn-primary" aria-label="저장하기" :disabled="saving" @click="save">{{ saving ? '저장하는 중…' : '저장하기' }}</button>
        <button type="button" class="btn btn-outline-dark" aria-label="처음 값으로" @click="resetOpen = true">처음 값으로</button>
        <RouterLink class="btn btn-outline-dark" to="/community/new" aria-label="내 설정 나누기">내 설정 나누기</RouterLink>
      </div>
      <p v-if="dirty" class="hint" role="status">저장하지 않은 변경이 있어요.</p>
    </template>

    <ConfirmDialog :open="resetOpen" title="처음 값으로 바꿀까요?" @confirm="resetToDefaults" @cancel="resetOpen = false">
      <p>글자 1.0배, 고대비 끔, 읽기 보통, 메뉴 오른쪽처럼 처음 값으로 바뀌어요. 저장하기를 눌러야 적용돼요.</p>
    </ConfirmDialog>
    <ConfirmDialog :open="leaveOpen" title="저장하지 않은 변경이 있어요" @confirm="leaveAnyway" @cancel="leaveOpen = false">
      <p>저장하지 않고 나가면 바꾼 내용이 사라져요. 그래도 나갈까요?</p>
    </ConfirmDialog>
  </section>
</template>

<style scoped>

.settings-tabs { display: flex; flex-wrap: wrap; gap: .5rem; margin-bottom: 1rem; }
.settings-tabs button { border-radius: 999px; }
.settings-tabs [aria-selected="true"] { box-shadow: inset 0 -4px var(--sm-yellow); }
.settings-panel fieldset { border: 1px solid var(--sm-line); background: var(--sm-card); border-radius: 24px; padding: 1rem 1.2rem; margin-bottom: 1rem; }
.settings-panel legend { float: none; width: auto; font-size: 1.1rem; font-weight: 700; padding-inline: .3rem; margin: 0; }
.row-controls { display: flex; flex-wrap: wrap; align-items: center; gap: .6rem; }
.scale-value { font-size: 1.4rem; font-weight: 700; min-width: 4.5rem; text-align: center; }
.preview { margin: .8rem 0 0; line-height: 1.4; overflow-wrap: anywhere; }

.toggle { min-width: 8rem; }
.hint { font-size: 1rem; font-weight: 400; color: var(--sm-muted); }
.rate-number { display: inline-flex; align-items: center; gap: .4rem; }
.rate-number input { width: 6rem; }
.menu-list { list-style: none; padding: 0; margin: 0; display: grid; gap: .5rem; }
.menu-list li { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: .5rem; padding: .3rem 0; border-bottom: 1px solid var(--sm-line); }
.menu-check { display: inline-flex; align-items: center; gap: .6rem; min-height: 48px; cursor: pointer; }
.menu-check input { width: 1.6rem; height: 1.6rem; }
.menu-move { display: inline-flex; gap: .4rem; }
.settings-actions { display: flex; flex-wrap: wrap; gap: .8rem; margin-top: 1.5rem; }
.settings-tabs button, .settings-panel button { min-width: 48px; min-height: 48px; }
.interest-mode { display: flex; align-items: center; gap: .75rem; min-height: 64px; padding: .6rem; cursor: pointer; }
.interest-mode input { width: 1.5rem; height: 1.5rem; flex-shrink: 0; }
.mode-hint { display: block; }
.topic-grid { display: grid; gap: .6rem; }
.topic-choice { display: flex; flex-wrap: wrap; gap: .5rem; }
.topic-choice > button:first-child { flex: 1; text-align: left; }
.topic-counts { list-style: none; padding: 0; }
.topic-counts li { margin-bottom: .8rem; }
.count-track { background: var(--sm-line); height: 1rem; border: 1px solid currentColor; }
.count-track > div { height: 100%; background: var(--sm-link); }
.log-table { overflow-x: auto; }
.log-table caption { caption-side: top; color: inherit; }
.recent-logs li { margin-bottom: .8rem; overflow-wrap: anywhere; }
.recent-logs time { display: block; }
.view-layout { display: grid; grid-template-columns: minmax(0, 1fr) 420px; gap: 1.2rem; align-items: start; }
.setting-rows { min-width: 0; }
.setting-rows fieldset { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: .5rem; }
.setting-rows legend { float: left; width: auto; max-width: 100%; flex: 1 1 150px; margin-bottom: .7rem; }
.setting-rows .row-controls { flex: 2 1 350px; justify-content: space-between; }
.range-value { flex: 1 1 90px; display: grid; text-align: center; min-width: 0; }
.range-value input { width: 100%; }
.range-value output { font-weight: 700; }
.switch-button { display: flex; flex-wrap: wrap; align-items: center; gap: .5rem; border: 0; padding: 4px; background: transparent; min-height: 48px; }
.switch-track { display: inline-flex; align-items: center; width: 72px; height: 40px; padding: 4px; border-radius: 999px; background: var(--sm-muted); border: 2px solid var(--sm-muted); }
.switch-track > span { width: 28px; height: 28px; border-radius: 50%; background: var(--sm-card); }
.switch-button[aria-checked="true"] .switch-track { background: var(--sm-link); border-color: var(--sm-link); }
.switch-button[aria-checked="true"] .switch-track > span { transform: translateX(32px); }
.settings-preview { padding: 1.2rem; min-width: 0; }
.preview-screen { border: 1px solid var(--sm-line); background: var(--sm-page); color: var(--sm-ink); padding: .8em; border-radius: 12px; overflow-wrap: anywhere; }
.preview-high { background: #000; color: #fff; border-color: #fff; }
.preview-top { border-bottom: 1px solid currentColor; padding-bottom: .5em; margin-bottom: .8em; font-weight: 700; }
.preview-option { display: flex; flex-wrap: wrap; gap: .4em; align-items: center; padding: .5em; margin-top: .5em; border: 1px solid currentColor; border-radius: 10px; }
.preview-screen .number-badge { font-size: inherit; min-width: 1.5em; min-height: 1.5em; }
.stats-grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 1rem; margin-bottom: 2rem; }
.stat-card { padding: 1rem; text-align: center; }
.stat-card strong { font-size: 2rem; }
.stat-card small { font-size: 1rem; margin-left: .2rem; }
.count-track { border-radius: 999px; overflow: hidden; }
.recent-logs { list-style: none; padding: 0; }
.recent-logs li { padding: 1rem; border: 1px solid var(--sm-line); border-radius: 24px; background: var(--sm-card); }
.recent-logs time { color: var(--sm-muted); }
@media (max-width: 1100px) { .view-layout { grid-template-columns: minmax(0, 1fr); } .settings-preview { max-width: 620px; width: 100%; } }
@media (max-width: 650px) { .stats-grid { grid-template-columns: minmax(0, 1fr); } }
</style>
