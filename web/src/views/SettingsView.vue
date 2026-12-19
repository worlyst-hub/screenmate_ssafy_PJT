<!-- docs/web-pages.md 4-5 · T-13 -->
<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, ref } from 'vue'
import { onBeforeRouteLeave, useRoute, useRouter } from 'vue-router'
import { getSettings, saveSettings } from '../api/community.js'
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
  { id: 'voice', label: '말하기', icon: '🎤' },
  { id: 'summary', label: '요약 듣기', icon: '🔊' },
  { id: 'easy', label: '쉬운 화면', icon: '🔍' },
  { id: 'font', label: '글자 크게', icon: '가' },
  { id: 'phone', label: '폰으로 말하기', icon: '📱' },
  { id: 'disconnect', label: '연결 끊기', icon: '⛔' },
]
const RATES = [{ value: 0.8, label: '느리게' }, { value: 1.0, label: '보통' }, { value: 1.2, label: '빠르게' }]
const TABS = [
  { id: 'view', label: '보기·듣기' },
  { id: 'menu', label: '메뉴·폰 연결' },
  { id: 'logs', label: '내 이용 기록' },
]

const route = useRoute()
const router = useRouter()
const ui = useUiStore()

const loading = ref(true)
const loadError = ref('')
const saving = ref(false)
const status = ref(route.query.welcome ? '가입했어요. 글자 크기부터 골라 볼까요?' : '')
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
let pendingLeave = null
let leaving = false

const clone = (value) => JSON.parse(JSON.stringify(value))
const menuButtons = () => order.value.filter((id) => shown.value.has(id))
const payload = () => ({ ...form.value, menu_buttons: menuButtons() })
const dirty = computed(() => form.value && saved.value
  && JSON.stringify(payload()) !== JSON.stringify(saved.value))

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
function toggleButton(id) {
  const next = new Set(shown.value)
  if (next.has(id)) next.delete(id)
  else next.add(id)
  shown.value = next
}

async function save() {
  if (saving.value) return
  saving.value = true
  errors.value = {}
  status.value = ''
  try {
    const { data } = await saveSettings(payload())
    fill(data)
    saved.value = payload()
    ui.setFontScale(data.font_scale)
    ui.setHighContrast(data.high_contrast)
    notifySettingsUpdated()
    status.value = '저장했어요.'
  } catch (cause) {
    errors.value = cause.response?.status === 400 ? cause.response.data : {}
    status.value = cause.response?.status === 400 ? '고칠 곳이 있어요. 빨간 글씨를 확인해 주세요.' : '저장하지 못했어요. 잠시 뒤 다시 해 주세요.'
  } finally {
    saving.value = false
  }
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
    <div v-if="loading" role="status">설정을 불러오는 중이에요…</div>
    <div v-else-if="loadError" role="alert">
      <p>{{ loadError }}</p>
      <button type="button" class="btn btn-outline-dark" aria-label="다시 불러오기" @click="load">↻ 다시 불러오기</button>
    </div>

    <template v-else>
      <div class="settings-tabs" role="tablist" aria-label="설정 종류">
        <button v-for="(item, index) in TABS" :id="`tab-${item.id}`" :key="item.id" ref="tabButtons" type="button" role="tab"
          :aria-selected="tab === item.id" :aria-controls="`panel-${item.id}`" :tabindex="tab === item.id ? 0 : -1"
          :aria-label="`${index + 1} ${item.label}`" @click="tab = item.id" @keydown="onTabKey($event, index)">
          {{ index + 1 }} {{ item.label }}
        </button>
      </div>

      <!-- 1 보기·듣기 -->
      <div v-show="tab === 'view'" id="panel-view" role="tabpanel" aria-labelledby="tab-view" class="settings-panel">
        <fieldset>
          <legend>글자 크기</legend>
          <div class="row-controls">
            <button type="button" class="btn btn-outline-dark" aria-label="글자 작게" :disabled="form.font_scale <= 1" @click="changeFont(-0.1)">가−</button>
            <output class="scale-value" aria-live="polite">{{ form.font_scale.toFixed(1) }}배</output>
            <button type="button" class="btn btn-outline-dark" aria-label="글자 크게" :disabled="form.font_scale >= 2" @click="changeFont(0.1)">가+</button>
          </div>
          <p class="preview" :style="{ fontSize: `${20 * form.font_scale}px` }">미리 보기: 오늘 날씨는 맑아요.</p>
          <FieldErrors id="error-font" :errors="errors.font_scale" />
        </fieldset>

        <fieldset>
          <legend>고대비 (검은 바탕에 흰 글씨)</legend>
          <button type="button" class="btn btn-outline-dark toggle" :aria-pressed="form.high_contrast" aria-label="고대비" @click="form.high_contrast = !form.high_contrast">
            {{ form.high_contrast ? '● 켜짐' : '○ 꺼짐' }}
          </button>
        </fieldset>

        <fieldset>
          <legend>기본 화면</legend>
          <div class="row-controls">
            <button type="button" class="btn btn-outline-dark" :aria-pressed="form.default_mode === 'easy'" aria-label="쉬운 화면" @click="form.default_mode = 'easy'">🔍 쉬운 화면</button>
            <button type="button" class="btn btn-outline-dark" :aria-pressed="form.default_mode === 'badge'" aria-label="번호 표시" @click="form.default_mode = 'badge'">① 번호 표시</button>
          </div>
        </fieldset>

        <fieldset>
          <legend>읽기 속도 <span class="hint">(소리는 확장 프로그램이 읽어 줘요)</span></legend>
          <div class="row-controls">
            <button v-for="rate in RATES" :key="rate.value" type="button" class="btn btn-outline-dark"
              :aria-pressed="form.tts_rate === rate.value" :aria-label="`읽기 속도 ${rate.label}`" @click="form.tts_rate = rate.value">
              {{ rate.label }}
            </button>
            <label class="rate-number">숫자로 <input v-model.number="form.tts_rate" class="form-control" type="number" min="0.5" max="2" step="0.1" aria-describedby="error-rate"></label>
          </div>
          <FieldErrors id="error-rate" :errors="errors.tts_rate" />
        </fieldset>

        <fieldset>
          <legend>페이지를 열면 자동으로 읽어 주기</legend>
          <button type="button" class="btn btn-outline-dark toggle" :aria-pressed="form.auto_read" aria-label="자동으로 읽어 주기" @click="form.auto_read = !form.auto_read">
            {{ form.auto_read ? '● 켜짐' : '○ 꺼짐' }}
          </button>
        </fieldset>
      </div>

      <!-- 2 메뉴·폰 연결 -->
      <div v-show="tab === 'menu'" id="panel-menu" role="tabpanel" aria-labelledby="tab-menu" class="settings-panel">
        <fieldset>
          <legend>메뉴 위치</legend>
          <div class="row-controls">
            <button type="button" class="btn btn-outline-dark" :aria-pressed="form.menu_side === 'left'" aria-label="메뉴 왼쪽" @click="form.menu_side = 'left'">◀ 왼쪽</button>
            <button type="button" class="btn btn-outline-dark" :aria-pressed="form.menu_side === 'right'" aria-label="메뉴 오른쪽" @click="form.menu_side = 'right'">오른쪽 ▶</button>
          </div>
        </fieldset>

        <fieldset>
          <legend>메뉴를 처음부터 펼쳐 두기</legend>
          <button type="button" class="btn btn-outline-dark toggle" :aria-pressed="form.menu_open" aria-label="메뉴 펼쳐 두기" @click="form.menu_open = !form.menu_open">
            {{ form.menu_open ? '● 켜짐' : '○ 꺼짐' }}
          </button>
        </fieldset>

        <fieldset>
          <legend>메뉴에 보일 버튼과 순서</legend>
          <ol class="menu-list">
            <li v-for="(id, index) in order" :key="id">
              <label class="menu-check">
                <input type="checkbox" :checked="shown.has(id)" @change="toggleButton(id)">
                <span>{{ MENU_BUTTONS.find((button) => button.id === id).icon }} {{ MENU_BUTTONS.find((button) => button.id === id).label }}</span>
              </label>
              <span class="menu-move">
                <button type="button" class="btn btn-outline-dark" :disabled="index === 0"
                  :aria-label="`${MENU_BUTTONS.find((button) => button.id === id).label} 위로`" @click="moveButton(id, -1)">▲</button>
                <button type="button" class="btn btn-outline-dark" :disabled="index === order.length - 1"
                  :aria-label="`${MENU_BUTTONS.find((button) => button.id === id).label} 아래로`" @click="moveButton(id, 1)">▼</button>
              </span>
            </li>
          </ol>
          <FieldErrors id="error-menu" :errors="errors.menu_buttons" />
        </fieldset>

        <fieldset>
          <legend>폰으로 말하기 사용 <span class="hint">(켜면 메뉴에 QR 버튼이 보여요)</span></legend>
          <button type="button" class="btn btn-outline-dark toggle" :aria-pressed="form.phone_enabled" aria-label="폰으로 말하기 사용" @click="form.phone_enabled = !form.phone_enabled">
            {{ form.phone_enabled ? '● 켜짐' : '○ 꺼짐' }}
          </button>
        </fieldset>
      </div>

      <!-- 3 내 이용 기록 -->
      <div v-show="tab === 'logs'" id="panel-logs" role="tabpanel" aria-labelledby="tab-logs" class="settings-panel">
        <p>이용 기록은 준비 중이에요.</p>
        <p>확장 프로그램에서 쉬운 화면(<kbd>Alt</kbd>+<kbd>S</kbd>)을 켜고 버튼을 누르면, 자주 쓴 기능이 여기에 모여요.</p>
      </div>

      <div class="settings-actions">
        <button type="button" class="btn btn-primary" aria-label="1 저장하기" :disabled="saving" @click="save">1 💾 {{ saving ? '저장하는 중…' : '저장하기' }}</button>
        <button type="button" class="btn btn-outline-dark" aria-label="2 처음 값으로" @click="resetOpen = true">2 ↺ 처음 값으로</button>
        <RouterLink class="btn btn-outline-dark" to="/community/new" aria-label="3 내 설정 나누기">3 ✎ 내 설정 나누기</RouterLink>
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
.settings-page { max-width: 48rem; }
.settings-tabs { display: flex; flex-wrap: wrap; gap: .5rem; margin-bottom: 1rem; }
.settings-tabs [role="tab"][aria-selected="true"] { background: #212529; color: #fff; }
.settings-panel fieldset { border: 2px solid #ced4da; border-radius: .75rem; padding: 1rem 1.2rem; margin-bottom: 1rem; }
.settings-panel legend { float: none; width: auto; font-size: 1.1rem; font-weight: 700; padding-inline: .3rem; margin: 0; }
.row-controls { display: flex; flex-wrap: wrap; align-items: center; gap: .6rem; }
.scale-value { font-size: 1.4rem; font-weight: 700; min-width: 4.5rem; text-align: center; }
.preview { margin: .8rem 0 0; line-height: 1.4; overflow-wrap: anywhere; }
.btn[aria-pressed="true"] { background: #212529; color: #fff; }
.toggle { min-width: 8rem; }
.hint { font-size: 1rem; font-weight: 400; color: #495057; }
.rate-number { display: inline-flex; align-items: center; gap: .4rem; }
.rate-number input { width: 6rem; }
.menu-list { list-style: none; padding: 0; margin: 0; display: grid; gap: .5rem; }
.menu-list li { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: .5rem; padding: .3rem 0; border-bottom: 1px solid #dee2e6; }
.menu-check { display: inline-flex; align-items: center; gap: .6rem; min-height: 48px; cursor: pointer; }
.menu-check input { width: 1.6rem; height: 1.6rem; }
.menu-move { display: inline-flex; gap: .4rem; }
.settings-actions { display: flex; flex-wrap: wrap; gap: .8rem; margin-top: 1.5rem; }
</style>
