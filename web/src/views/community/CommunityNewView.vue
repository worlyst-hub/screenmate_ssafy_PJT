<script setup>
import { useRouter } from 'vue-router'
import PostForm from '../../components/PostForm.vue'
const router = useRouter()
</script>
<template>
  <section class="editor-page">
    <h1 class="mb-4">글쓰기</h1>
    <PostForm @saved="router.push('/community/' + $event.id)" @cancel="router.back()" />
  </section>
</template>
