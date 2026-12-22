import { createRouter, createWebHistory } from 'vue-router'

const routes = [
  { path: "/words", name: "words", component: () => import("../views/WordsView.vue"), meta: { title: "쉬운 말 풀이", requiresAuth: true } },
  { path: '/', name: 'home', component: () => import('../views/HomeView.vue'), meta: { title: '홈' } },
  { path: '/install', name: 'install', component: () => import('../views/InstallView.vue'), meta: { title: '설치 안내' } },
  { path: '/login', name: 'login', component: () => import('../views/LoginView.vue'), meta: { title: '로그인' } },
  { path: '/signup', name: 'signup', component: () => import('../views/SignupView.vue'), meta: { title: '회원가입' } },
  { path: '/settings', name: 'settings', component: () => import('../views/SettingsView.vue'), meta: { title: '내 설정', requiresAuth: true } },
  { path: '/community', name: 'community', component: () => import('../views/community/CommunityListView.vue'), meta: { title: '설정 나눔' } },
  { path: '/community/new', name: 'community-new', component: () => import('../views/community/CommunityNewView.vue'), meta: { title: '글쓰기', requiresAuth: true } },
  { path: '/community/:id', name: 'community-detail', component: () => import('../views/community/CommunityDetailView.vue'), meta: { title: '글 상세' } },
  { path: '/community/:id/edit', name: 'community-edit', component: () => import('../views/community/CommunityEditView.vue'), meta: { title: '글 수정', requiresAuth: true } },
  { path: '/remote', name: 'remote-pc', component: () => import('../views/RemoteView.vue'), meta: { title: '휴대폰 마이크 연결' } },
  { path: '/remote/:code', name: 'remote', component: () => import('../views/RemoteView.vue'), meta: { title: '폰으로 말하기', bare: true } },
  { path: '/:pathMatch(.*)*', name: 'not-found', component: () => import('../views/NotFoundView.vue'), meta: { title: '페이지를 찾을 수 없어요' } },
]

const router = createRouter({
  history: createWebHistory(),
  routes,
  // 뒤로·앞으로 가기는 보던 위치로, 구역 링크(#guide)는 그 화면이 직접 내려 주고, 나머지 이동은 맨 위에서 시작한다.
  scrollBehavior(to, from, savedPosition) {
    if (savedPosition) return savedPosition
    if (to.hash) return false
    return { top: 0 }
  },
})

router.beforeEach((to) => {
  if (to.meta.requiresAuth && !localStorage.getItem('sm_token')) {
    return { name: 'login', query: { next: to.fullPath } }
  }
})

router.afterEach((to) => {
  document.title = `${to.meta.title} | ScreenMate`
})

export default router
