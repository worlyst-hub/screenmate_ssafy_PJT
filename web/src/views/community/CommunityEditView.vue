<script setup>
import { ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { getPost } from '../../api/community.js'
import PostForm from '../../components/PostForm.vue'
const route = useRoute(), router = useRouter()
const post = ref(null), message = ref(''), loading = ref(false)
let requestId = 0
watch(() => route.params.id, async (id) => {
  const request = ++requestId
  post.value = null
  message.value = ''
  loading.value = true
  try {
    const { data } = await getPost(id)
    if (request !== requestId) return
    if (data.is_mine) post.value = data
    else message.value = '내가 쓴 글만 고칠 수 있어요'
  } catch (error) {
    if (request === requestId) message.value = error.response?.status === 404 ? '글을 찾을 수 없어요' : '글을 불러오지 못했어요.'
  } finally { if (request === requestId) loading.value = false }
}, { immediate: true })
</script>
<template>
  <section class="editor-page">
    <h1 class="mb-4">글 수정</h1>
    <p v-if="loading" role="status">글을 불러오고 있어요…</p>
    <p v-if="message" role="alert">{{ message }}</p>
    <PostForm v-if="post" :key="post.id" :post="post" @saved="router.push('/community/' + $event.id)" @cancel="router.back()" />
    <RouterLink v-else-if="!loading" to="/community">← 목록으로</RouterLink>
  </section>
</template>
