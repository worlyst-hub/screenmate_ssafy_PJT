<script setup>
import { ref } from 'vue'
import { notifyExtension, connectExtension } from '../extension.js'
import { version } from '../../../extension/public/manifest.json'
import AccountPage from '../components/AccountPage.vue'
const deployed = import.meta.env.VITE_SITE_BUILD === "true"
const message = ref(''), copyFailed = ref(false)
const folder = deployed ? 'ScreenMate-' + version : 'dist'
const connection = ref('')
async function checkExtension() {
  connection.value = '확장 프로그램을 확인하고 있어요.'
  const result = await notifyExtension({ checkVersion: true })
  if (!result.version) {
    connection.value = '배포용 확장 프로그램을 확인하지 못했어요. 같은 Chrome 프로필에서 ' + folder + ' 폴더를 불러온 뒤 이 페이지를 새로고침해 주세요.'
    return
  }
  const token = localStorage.getItem('sm_token')
  const prefix = '연결된 버전 ' + result.version + '. '
  if (!token) { connection.value = prefix + '이 사이트에서 로그인해 주세요.'; return }
  const sync = await connectExtension(token)
  connection.value = prefix + (sync.signedIn ? '로그인이 연결됐어요. 다음 탭을 새로고침해 주세요.' : '로그인 연결을 확인하지 못했어요. 잠시 후 다시 확인해 주세요.')
}
const steps = [
  { title: '확장 프로그램 파일 받기', text: '받은 ' + folder + ' 폴더를 컴퓨터에 보관해 주세요. 압축 파일이면 먼저 압축을 풀어 주세요.' },
  { title: '개발자 모드 켜기', text: 'Chrome 주소창에 아래 주소를 넣고, 오른쪽 위 “개발자 모드”를 켜 주세요.', address: 'chrome://extensions' },
  { title: folder + ' 폴더 선택하기', text: '“압축해제된 확장 프로그램을 로드합니다”를 누르고, manifest.json이 들어 있는 ' + folder + ' 폴더를 선택해 주세요.' },
  { title: '주소창 옆에 고정하기', text: '주소창 옆 퍼즐 모양을 누르고 ScreenMate 옆의 핀을 눌러 고정해 주세요.' },
  { title: '이 사이트에서 로그인하기', text: '계정이 없다면 회원가입한 뒤 글자 크기와 메뉴를 골라 주세요.' },
  { title: '쉬운 화면 열기', text: '이용하려는 사이트를 열고 Alt+S를 눌러 보세요. 다시 누르면 쉬운 화면을 닫아요.' },
  { title: '오른쪽 메뉴 손잡이 열기', text: '메뉴 손잡이를 눌러 요약 듣기, 말로 질문, 폰 연결을 골라 보세요. 설정에서 메뉴를 왼쪽으로 옮길 수도 있어요.' },
  { title: '말로 부탁하기', text: '“3번 눌러 줘”, “아래로”, “뒤로 가 줘”, “글자 크게”라고 말해 보세요.' },
]
async function copyAddress(address) {
  try {
    await navigator.clipboard.writeText(address)
    copyFailed.value = false
    message.value = '주소를 복사했어요. Chrome 주소창에 붙여 넣어 주세요.'
  } catch {
    copyFailed.value = true
    message.value = '주소를 복사하지 못했어요. 주소창에 ' + address + '를 직접 입력해 주세요.'
  }
}
</script>

<template>
  <AccountPage>
    <h1>설치·사용 안내</h1>
    <p v-if="!deployed" class="alert alert-info">이 페이지는 로컬 개발용이에요. 휴대폰과 연결하려면 <a href="https://screenmate-ssafy.onrender.com/install">배포용 설치 안내</a>에서 확장 프로그램을 받으세요.</p>
    <p>지금은 Chrome 웹 스토어에 등록하기 전이에요. 압축을 푼 파일을 개발자 모드로 설치해 주세요.</p>
    <a v-if="deployed" class="btn btn-outline-dark me-2 mb-4" :href="'/' + folder + '.zip'" download>Chrome 확장 프로그램 {{ version }} 받기</a>
    <button v-if="deployed" class="btn btn-outline-dark me-2 mb-4" @click="checkExtension">설치 버전과 로그인 확인</button>
    <p v-if="connection" role="status">{{ connection }}</p>
    <a href="#install-step-1" class="btn btn-primary mb-4" aria-label="설치하러 가기 첫 단계로 이동">설치하러 가기</a>
    <p v-if="message" :role="copyFailed ? 'alert' : 'status'" class="alert alert-info">{{ message }}</p>
    <ol class="list-unstyled d-grid gap-4">
      <li v-for="(step, index) in steps" :id="'install-step-' + (index + 1)" :key="step.title" class="card p-3" tabindex="-1">
        <h2>{{ step.title }}</h2><p>{{ step.text }}</p>
        <template v-if="step.address"><code class="mb-2">{{ step.address }}</code><button class="btn btn-outline-dark align-self-start" type="button" aria-label="확장 프로그램 관리 주소 복사" @click="copyAddress(step.address)">주소 복사</button></template>
        <div v-if="index === 4" class="d-flex flex-wrap gap-3"><RouterLink to="/login" aria-label="로그인하기">로그인하기</RouterLink><RouterLink to="/signup" aria-label="회원가입하기">회원가입하기</RouterLink></div>
      </li>
    </ol>
    <section class="card p-3 my-4" aria-labelledby="shortcut-title">
      <h2 id="shortcut-title">단축키 바꾸는 법</h2><p>아래 주소를 Chrome 주소창에 넣고 ScreenMate의 단축키를 바꿔 주세요.</p>
      <code class="mb-2">chrome://extensions/shortcuts</code>
      <button type="button" class="btn btn-outline-dark align-self-start" aria-label="단축키 설정 주소 복사" @click="copyAddress('chrome://extensions/shortcuts')">주소 복사</button>
    </section>
    <aside class="alert alert-warning"><h2>이런 곳에서는 동작하지 않아요</h2><p class="mb-0">chrome:// 페이지, Chrome 웹 스토어, PDF 화면에서는 확장 프로그램을 사용할 수 없어요. 일반 웹사이트에서 사용해 주세요.</p></aside>
  </AccountPage>
</template>
