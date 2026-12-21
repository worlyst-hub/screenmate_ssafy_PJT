<script setup>
import { computed, ref, watch } from 'vue'
import { categories, targets as targetLabels, getSettings, createPost, updatePost } from '../api/community.js'
import SettingSummary from './SettingSummary.vue'
import ConfirmDialog from './ConfirmDialog.vue'
// 공통 API 이름표는 유지하고 화면에서는 장식 아이콘을 뺀다.
const targets = Object.fromEntries(Object.entries(targetLabels).map(([key, label]) => [key, label.replace(/^[👓✋🌱🔊🌼]\s*/u, '')]))
const props = defineProps({ post: { type: Object, default: null } })
const emit = defineEmits(['saved', 'cancel'])
const form = ref({ category: props.post?.category ?? 'share', target: props.post?.target ?? 'low_vision', title: props.post?.title ?? '', content: props.post?.content ?? '', refresh_snapshot: false })
const settings = ref(null), errors = ref({}), message = ref(''), busy = ref(false), loadingSettings = ref(false), confirming = ref(false)
const needsCurrent = computed(() => form.value.category === 'share' && (!props.post || props.post.category !== 'share' || form.value.refresh_snapshot))
const preview = computed(() => needsCurrent.value ? settings.value : props.post?.setting_snapshot)
let settingsRequest = 0
watch(needsCurrent, async (needed) => {
  const request = ++settingsRequest
  loadingSettings.value = false
  if (!needed) return
  loadingSettings.value = true
  settings.value = null
  message.value = ''
  try {
    const { data } = await getSettings()
    if (request === settingsRequest) settings.value = data
  } catch {
    if (request === settingsRequest) message.value = '내 설정을 불러오지 못했어요. 잠시 뒤 다시 시도해 주세요.'
  } finally { if (request === settingsRequest) loadingSettings.value = false }
}, { immediate: true })
function prepare() {
  errors.value = {}
  if (!form.value.title.trim()) errors.value.title = ['제목을 입력해 주세요.']
  if (!form.value.content.trim()) errors.value.content = ['내용을 입력해 주세요.']
  if (form.value.title.length > 100) errors.value.title = ['제목은 100자까지 쓸 수 있어요.']
  if (Object.keys(errors.value).length) return
  confirming.value = true
}
async function save() {
  busy.value = true
  message.value = ''
  try {
    const { data } = props.post ? await updatePost(props.post.id, form.value) : await createPost(form.value)
    confirming.value = false
    emit('saved', data)
  } catch (error) {
    confirming.value = false
    if (error.response?.status === 400) {
      errors.value = error.response.data
      message.value = '입력 내용을 확인해 주세요.'
    } else message.value = error.response?.status === 403 ? '내가 쓴 글만 고칠 수 있어요' : '글을 저장하지 못했어요. 다시 시도해 주세요.'
  } finally { busy.value = false }
}
</script>
<template>
  <form class="post-form" novalidate @submit.prevent="prepare">
    <p v-if="message" role="alert" class="alert alert-danger">{{ message }}</p>
    <div class="mb-4">
      <label for="post-category" class="form-label">분류</label>
      <select id="post-category" v-model="form.category" class="form-select" aria-describedby="category-error" :disabled="busy">
        <option v-for="(label, value) in categories" :key="value" :value="value">{{ label }}</option>
      </select>
      <p id="category-error" class="text-danger">{{ errors.category?.join(' ') }}</p>
    </div>
    <div class="mb-4">
      <label for="post-target" class="form-label">누구에게 맞는 내용인가요?</label>
      <select id="post-target" v-model="form.target" class="form-select" aria-describedby="target-error" :disabled="busy">
        <option v-for="(label, value) in targets" :key="value" :value="value">{{ label }}</option>
      </select>
      <p id="target-error" class="text-danger">{{ errors.target?.join(' ') }}</p>
    </div>
    <div class="mb-4">
      <label for="post-title" class="form-label">제목 (100자까지)</label>
      <input id="post-title" v-model="form.title" class="form-control" maxlength="100" required aria-describedby="title-error" :aria-invalid="Boolean(errors.title)" :disabled="busy">
      <p id="title-error" class="text-danger">{{ errors.title?.join(' ') }}</p>
    </div>
    <div class="mb-4">
      <label for="post-content" class="form-label">내용</label>
      <textarea id="post-content" v-model="form.content" class="form-control" rows="7" required aria-describedby="content-error" :aria-invalid="Boolean(errors.content)" :disabled="busy"></textarea>
      <p id="content-error" class="text-danger">{{ errors.content?.join(' ') }}</p>
    </div>
    <div v-if="form.category === 'share'" class="attachment-card mb-4">
      <h2>첨부할 설정</h2>
      <label v-if="post" class="d-flex align-items-center gap-3 py-2">
        <input v-model="form.refresh_snapshot" type="checkbox" :disabled="busy">지금 내 설정으로 다시 첨부
      </label>
      <p>{{ needsCurrent ? '이 설정이 함께 올라가요. 저장하는 순간의 내 설정이 첨부돼요.' : '기존에 첨부한 설정을 유지해요.' }}</p>
      <p v-if="loadingSettings" role="status">내 설정을 불러오고 있어요…</p>
      <SettingSummary :settings="preview" />
    </div>
    <p v-if="errors.non_field_errors" role="alert">{{ errors.non_field_errors.join(' ') }}</p>
    <div class="post-actions">
      <button type="submit" class="btn btn-primary" :aria-label="post ? '저장하기' : '올리기'" :disabled="busy || loadingSettings || (needsCurrent && !settings)">{{ post ? '저장하기' : '올리기' }}</button>
      <button type="button" class="btn btn-outline-dark" aria-label="취소" :disabled="busy" @click="emit('cancel')">취소</button>
    </div>
    <ConfirmDialog :open="confirming" :busy="busy" :title="post ? '글을 저장할까요?' : '글을 올릴까요?'" @cancel="confirming = false" @confirm="save">
      <p>제목과 내용을 확인해 주세요. 다른 사람도 이 글을 볼 수 있어요.</p>
    </ConfirmDialog>
  </form>
</template>
<style scoped>
.post-form { width: 100%; }
#post-content { min-height: 280px; }
.post-actions { display: flex; flex-wrap: wrap; flex-direction: row-reverse; justify-content: flex-start; gap: .8rem; }
input, select, textarea, button { font-size: inherit; min-height: 48px; }
input[type=checkbox] { width: 1.5rem; flex-shrink: 0; }
</style>
