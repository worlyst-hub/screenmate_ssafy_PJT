<script setup>
import { computed, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { targets as targetLabels, dateLabel, getPost, listComments, createComment, updateComment, deleteComment, deletePost,
  likePost, unlikePost, getSettings, saveSettings, settingLabels, settingValue } from '../../api/community.js'
import { notifySettingsUpdated } from '../../extension.js'
import SettingSummary from '../../components/SettingSummary.vue'
import ConfirmDialog from '../../components/ConfirmDialog.vue'

// 공통 API 이름표는 유지하고 화면에서는 장식 아이콘을 뺀다.
const targets = Object.fromEntries(Object.entries(targetLabels).map(([key, label]) => [key, label.replace(/^[👓✋🌱🔊🌼]\s*/u, '')]))
const route = useRoute(), router = useRouter()
const post = ref(null), comments = ref([]), loading = ref(false), busy = ref(false)
const error = ref(''), notice = ref(''), commentError = ref(''), commentsError = ref(''), content = ref('')
const dialog = ref(null), previousSettings = ref(null)
const edit = ref(null)
let generation = 0
const dialogTitle = computed(() => ({ edit: '수정한 댓글을 저장할까요?', apply: '내 설정에 적용할까요?', undo: '원래 설정으로 돌릴까요?', post: '이 글을 지울까요?', comment: '이 댓글을 지울까요?', submit: '댓글을 올릴까요?' })[dialog.value?.kind] ?? '확인해 주세요')
function requireLogin() {
  if (localStorage.getItem('sm_token')) return true
  router.push({ path: '/login', query: { next: route.fullPath } })
  return false
}
watch(() => route.params.id, async (id) => {
  const current = ++generation
  post.value = null
  comments.value = []
  edit.value = null
  previousSettings.value = null
  dialog.value = null
  error.value = notice.value = commentError.value = commentsError.value = content.value = ''
  loading.value = true
  busy.value = false
  try {
    const { data } = await getPost(id)
    if (current !== generation) return
    post.value = data
    await loadComments(id, current)
  } catch (failure) {
    if (current === generation) error.value = failure.response?.status === 404 ? '글을 찾을 수 없어요' : '글을 불러오지 못했어요. 잠시 뒤 다시 시도해 주세요.'
  } finally { if (current === generation) loading.value = false }
}, { immediate: true })

async function loadComments(id = post.value.id, current = generation) {
  try {
    const { data } = await listComments(id)
    if (current !== generation) return
    comments.value = data
    commentsError.value = ''
  } catch { if (current === generation) commentsError.value = '댓글을 불러오지 못했어요. 다시 시도해 주세요.' }
}
async function toggleLike() {
  if (!requireLogin() || busy.value) return
  const current = generation, id = post.value.id, liked = post.value.liked
  busy.value = true
  error.value = ''
  try {
    if (liked) await unlikePost(id)
    else await likePost(id)
    const { data } = await getPost(id)
    if (current === generation) post.value = data
  } catch { if (current === generation) error.value = '좋아요를 바꾸지 못했어요. 다시 시도해 주세요.' }
  finally { if (current === generation) busy.value = false }
}
async function prepareApply() {
  if (!requireLogin() || busy.value) return
  const current = generation
  busy.value = true
  error.value = notice.value = ''
  try {
    const { data: before } = await getSettings()
    if (current !== generation) return
    const after = JSON.parse(JSON.stringify(post.value.setting_snapshot))
    const changes = Object.keys(settingLabels).filter((key) => JSON.stringify(before[key]) !== JSON.stringify(after[key]))
      .map((key) => `${settingLabels[key]} ${settingValue(key, before[key])} → ${settingValue(key, after[key])}`)
    if (!changes.length) notice.value = '이미 같은 설정이에요'
    else dialog.value = { kind: 'apply', before, after, changes }
  } catch { if (current === generation) error.value = '내 설정을 불러오지 못했어요. 다시 시도해 주세요.' }
  finally { if (current === generation) busy.value = false }
}
function prepareComment() {
  if (!requireLogin() || busy.value) return
  commentError.value = ''
  if (!content.value.trim()) { commentError.value = '댓글을 입력해 주세요.'; return }
  if (content.value.length > 1000) { commentError.value = '댓글은 1000자까지 쓸 수 있어요.'; return }
  dialog.value = { kind: 'submit', content: content.value }
}
async function confirm() {
  if (busy.value || !dialog.value) return
  const action = dialog.value, current = generation, id = post.value.id
  busy.value = true
  error.value = notice.value = ''
  try {
    if (action.kind === 'apply' || action.kind === 'undo') {
      await saveSettings(action.kind === 'apply' ? action.after : previousSettings.value)
      notifySettingsUpdated()
      if (current !== generation) return
      if (action.kind === 'apply') {
        previousSettings.value = action.before
        notice.value = '적용했어요'
      } else { previousSettings.value = null; notice.value = '원래 설정으로 돌렸어요' }
    } else if (action.kind === 'post') {
      await deletePost(id)
      if (current === generation) await router.push('/community')
    } else if (action.kind === 'comment') {
      await deleteComment(id, action.id)
      if (current !== generation) return
      comments.value = comments.value.filter((comment) => comment.id !== action.id)
      post.value.comment_count = Math.max(0, post.value.comment_count - 1)
      notice.value = '댓글을 지웠어요'
    } else if (action.kind === 'edit') {
      const { data } = await updateComment(id, action.id, action.content)
      if (current !== generation) return
      comments.value = comments.value.map(item => item.id === data.id ? data : item)
      edit.value = null
      notice.value = '댓글을 수정했어요'
    } else if (action.kind === 'submit') {
      const { data } = await createComment(id, action.content)
      if (current !== generation) return
      comments.value.push(data)
      post.value.comment_count += 1
      content.value = ''
      notice.value = '댓글을 올렸어요'
    }
  } catch (failure) {
    if (current !== generation) return
    if (action.kind === 'submit' && failure.response?.status === 400) commentError.value = failure.response.data.content?.join(' ') ?? '댓글 내용을 확인해 주세요.'
    else error.value = failure.response?.status === 403 ? '내가 쓴 글이나 댓글만 지울 수 있어요.' : '처리하지 못했어요. 다시 시도해 주세요.'
  } finally { if (current === generation) { busy.value = false; dialog.value = null } }
}
</script>

<template>
  <section class="detail-page" :aria-busy="loading">
    <RouterLink to="/community" class="mb-3">목록으로</RouterLink>
    <p v-if="loading" role="status">글을 불러오고 있어요…</p>
    <p v-if="error" role="alert" class="alert alert-danger">{{ error }}</p>
    <p v-if="notice" role="status" class="alert alert-success">{{ notice }}</p>
    <article v-if="post">
      <p class="muted">{{ targets[post.target] }} · {{ post.category_label }}</p>
      <h1>{{ post.title }}</h1>
      <p class="muted">{{ post.author }} · <time :datetime="post.created_at">{{ dateLabel(post.created_at) }}</time></p>
      <div class="detail-actions">
        <button type="button" class="btn btn-outline-dark like-button" aria-label="좋아요" :aria-pressed="post.liked" :disabled="busy" @click="toggleLike">좋아요 {{ post.like_count }}</button>
        <button v-if="previousSettings" type="button" class="btn btn-outline-dark" aria-label="원래대로 돌리기" :disabled="busy" @click="dialog = { kind: 'undo' }">원래대로 돌리기</button>
        <div v-if="post.is_mine || post.can_delete" class="author-actions">
          <RouterLink v-if="post.is_mine" :to="'/community/' + post.id + '/edit'" class="btn btn-outline-dark" aria-label="글 수정">수정</RouterLink>
          <button v-if="post.can_delete" type="button" class="btn btn-outline-danger" aria-label="글 삭제" :disabled="busy" @click="dialog = { kind: 'post' }">삭제</button>
        </div>
      </div>
      <p class="post-content my-4">{{ post.content }}</p>
      <section v-if="post.setting_snapshot" class="attachment-card" aria-labelledby="attached-title">
        <h2 id="attached-title">첨부된 설정</h2>
        <SettingSummary :settings="post.setting_snapshot" detailed />
        <button type="button" class="btn btn-primary mt-3" aria-label="내 설정에 적용" :disabled="busy" @click="prepareApply">내 설정에 적용</button>
      </section>
      <section aria-labelledby="comments-title" class="mt-5">
        <h2 id="comments-title">댓글 {{ post.comment_count }}</h2>
        <p v-if="commentsError" role="alert">{{ commentsError }}</p>
        <button v-if="commentsError" type="button" class="btn btn-outline-dark" aria-label="댓글 다시 불러오기" :disabled="busy" @click="loadComments()">댓글 다시 불러오기</button>
        <p v-if="!comments.length && !commentsError && !loading">첫 댓글을 남겨 주세요.</p>
        <form novalidate @submit.prevent="prepareComment">
          <label for="comment-content" class="form-label">댓글 쓰기 (1000자까지)</label>
          <textarea id="comment-content" v-model="content" class="form-control" rows="3" maxlength="1000" aria-describedby="comment-error" :aria-invalid="Boolean(commentError)" :disabled="busy"></textarea>
          <p id="comment-error" class="text-danger">{{ commentError }}</p>
          <button type="submit" class="btn btn-primary" aria-label="댓글 올리기" :disabled="busy">등록</button>
        </form>
        <ul class="list-unstyled">
          <li v-for="comment in comments" :key="comment.id" class="card comment-card p-3 my-3">
            <div class="comment-heading"><p class="muted">{{ comment.author }} · <time :datetime="comment.created_at">{{ dateLabel(comment.created_at) }}</time></p>
            <button v-if="comment.is_mine" type="button" class="btn btn-outline-dark" :disabled="busy || !!edit"
              :aria-label="'내 댓글 수정 ' + comment.content.slice(0, 30)" @click="edit = { id: comment.id, content: comment.content }">수정</button>
            <button v-if="comment.can_delete && edit?.id !== comment.id" type="button" class="btn btn-outline-danger" :aria-label="(comment.is_mine ? '내 댓글 삭제: ' : '댓글 삭제: ') + comment.content.slice(0, 30)" :disabled="busy" @click="dialog = { kind: 'comment', id: comment.id }">삭제</button>
            </div>
            <form v-if="edit?.id === comment.id" @submit.prevent="dialog = { kind: 'edit', ...edit }">
              <label for="edit-comment">댓글 수정</label>
              <textarea id="edit-comment" v-model="edit.content" class="form-control" maxlength="1000" :disabled="busy" />
              <button class="btn btn-primary" :disabled="busy || !edit.content.trim()">수정 저장</button>
              <button class="btn btn-outline-dark" type="button" :disabled="busy" @click="edit = null">취소</button>
            </form>
            <p v-else class="post-content mb-0">{{ comment.content }}</p>
          </li>
        </ul>

      </section>
    </article>
    <ConfirmDialog :open="Boolean(dialog)" :title="dialogTitle" :busy="busy" @cancel="dialog = null" @confirm="confirm">
      <template v-if="dialog?.kind === 'apply'">
        <p>다음 항목이 바뀌어요.</p>
        <ul><li v-for="change in dialog.changes" :key="change">{{ change }}</li></ul>
      </template>
      <p v-else-if="dialog?.kind === 'undo'">이 화면에서 적용하기 전의 설정으로 돌아가요.</p>
      <p v-else-if="dialog?.kind === 'submit' || dialog?.kind === 'edit'" class="post-content">{{ dialog.content }}</p>
      <p v-else>지운 내용은 되돌릴 수 없어요.</p>
    </ConfirmDialog>
  </section>
</template>

<style scoped>
.post-content { white-space: pre-wrap; overflow-wrap: anywhere; }
button, textarea { font-size: inherit; min-height: 48px; }
.detail-actions, .author-actions, .comment-heading { display: flex; flex-wrap: wrap; align-items: center; gap: .6rem; }
.detail-actions { margin: 1.5rem 0; }
.author-actions { margin-left: auto; }
.like-button { color: var(--sm-heart); }
.like-button[aria-pressed="true"] { color: var(--sm-on-ink); }
.comment-heading { justify-content: space-between; margin-bottom: .8rem; }
.comment-heading p { margin: 0; }
.comment-heading button { border-radius: 999px; }
[aria-labelledby="comments-title"] { border-top: 1px solid var(--sm-line); padding-top: 1.5rem; }
</style>
