<script setup>
import { onUnmounted, ref } from 'vue'
import { voiceCommand } from './voice-command.js'
import { glossary } from './glossary.js'
import { collectPage } from './readable-page.js'
import { MESSAGE_TYPES, receiveMessage, sendMessage } from '../shared/messages.js'

const { ctx } = defineProps({ ctx: { type: Object, required: true } })
const opened = ref(false)
const terms = ref(null)

function explainPage() {
  const text = collectPage().blocks.map(block => block.text).join('\n')
  terms.value = glossary(text)
}

async function readTerm(item) {
  try {
    const result = await sendMessage(MESSAGE_TYPES.SPEAK, { text: item.term + '. ' + item.alternative })
    if (!result?.ok && !result?.cancelled) throw Error()
  } catch {
    status.value = '풀이를 읽지 못했어요.'
  }
}
const busy = ref(false)
const status = ref('')
const summary = ref(null)
const query = ref('')
const answer = ref('')
const answerError = ref('')
let answerRevision = 0
const answering = ref(false)
const searchResults = ref(null)
const searchStatus = ref('')
const searching = ref(false)
let revision = 0
let searchRevision = 0

async function runLocal() {
  const command = voiceCommand(query.value)
  if (!command) return
  if (command.action === 'SUMMARIZE') return read()
  if (['ZOOM', 'OPEN'].includes(command.action) && !ctx.isOverlayOpen()) {
    searchStatus.value = '먼저 쉬운 화면을 열고 버튼 번호를 확인해 주세요.'
    return
  }
  const result = await ctx.runCommand(command)
  searchStatus.value = result?.message || '화면을 확인해 주세요.'
}

async function ask() {
  if (!query.value.trim()) return
  const current = ++answerRevision
  answerError.value = ''
  answering.value = true
  answer.value = ''
  try {
    const result = await sendMessage(MESSAGE_TYPES.SPEECH_TEXT, { question: query.value })
    if (current !== answerRevision) return
    if (result?.data?.answer) answer.value = result.data.answer
    else answerError.value = result?.error ?? 'AI 답변을 받지 못했어요.'
  } catch {
    if (current === answerRevision) answerError.value = 'AI 답변 서버에 연결할 수 없어요.'
  } finally {
    if (current === answerRevision) answering.value = false
  }
}


async function readAnswer() {
  try {
    const result = await sendMessage(MESSAGE_TYPES.SPEAK, { text: answer.value })
    if (!result?.ok && !result?.cancelled) throw Error()
  } catch {
    answerError.value = '답변 음성을 재생하지 못했어요.'
  }
}

async function search() {
  const current = ++searchRevision
  if (!query.value.trim()) return
  searching.value = true
  searchResults.value = null
  searchStatus.value = '네이버에서 검색하고 있어요.'
  try {
    const result = await sendMessage(MESSAGE_TYPES.SPEECH_TEXT, { query: query.value })
    if (current !== searchRevision) return
    if (!result?.data) throw Error(result?.error ?? '검색 서버를 확인해 주세요.')
    searchResults.value = result.data
    searchStatus.value = result.data.items.length ? '' : '검색 결과가 없어요.'
  } catch (error) {
    if (current === searchRevision) searchStatus.value = error.message
  } finally {
    if (current === searchRevision) searching.value = false
  }
}

async function openPhonePairing() {
  try {
    const result = await sendMessage(MESSAGE_TYPES.PHONE_PAIR)
    if (!result?.ok) throw new Error()
  } catch {
    searchStatus.value = '휴대폰 연결 화면을 열 수 없어요. ScreenMate 웹 주소를 확인해 주세요.'
  }
}

function openMicrophone() {
  sendMessage(MESSAGE_TYPES.SPEECH_TEXT, { openMicrophone: true }).catch(() => {
    searchStatus.value = '마이크 화면을 열 수 없어요. 검색어를 직접 입력할 수 있어요.'
  })
}

const removeListener = receiveMessage(({ payload }, _sender, reply) => {
  if (typeof payload?.transcript !== 'string') return
  query.value = payload.transcript.trim()
  opened.value = true
  answerRevision++
  answering.value = false
  answer.value = answerError.value = ''
  if (query.value) searchStatus.value = '인식한 문장을 확인하고 원하는 버튼을 눌러 주세요.'
  else searchStatus.value = '궁금한 내용을 다시 말하거나 직접 입력해 주세요.'
  reply({ ok: true })
}, [MESSAGE_TYPES.SPEECH_TEXT])
onUnmounted(removeListener)

function stop() {
  ++revision
  busy.value = false
  sendMessage(MESSAGE_TYPES.SPEAK, { stop: true }).catch(() => {})
  status.value = '읽어주기를 멈췄어요.'
}

async function read() {
  const current = ++revision
  busy.value = true
  summary.value = null
  status.value = '현재 페이지를 쉽게 정리하고 있어요.'
  try {
    const page = await (ctx.getPageModel?.() ?? collectPage())
    if (!page?.blocks?.length) throw Error('이 페이지에서 읽을 글을 찾지 못했어요.')
    const result = await sendMessage(MESSAGE_TYPES.PAGE_PARSED, page)
    if (current !== revision) return
    if (!result?.data) throw Error(result?.error ?? '요약 서버에 연결할 수 없어요.')
    summary.value = result.data
    status.value = '자연스러운 한국어 음성으로 읽어주고 있어요.'
    const playback = await sendMessage(MESSAGE_TYPES.SPEAK, { text: result.data.sentences.join(' ') })
    if (current !== revision) return
    if (!playback?.ok) throw Error('음성을 재생하지 못했어요. 화면의 요약을 확인할 수 있어요.')
    status.value = playback.fallback ? '기본 한국어 음성으로 읽었어요.' : '읽어주기가 끝났어요.'
  } catch (error) {
    if (current === revision) status.value = error.message
  } finally {
    if (current === revision) busy.value = false
  }
}
</script>

<template>
  <button type="button" class="sm-handle" :aria-expanded="opened" aria-controls="sm-drawer"
    :aria-label="opened ? 'ScreenMate 메뉴 접기' : 'ScreenMate 메뉴 열기'" @click="opened = !opened">
    ScreenMate
  </button>
  <section v-if="opened" id="sm-drawer" class="sm-drawer" aria-label="ScreenMate 메뉴">
    <h2>ScreenMate</h2>
    <div class="sm-controls">
      <button type="button" :disabled="busy" @click="read">1. 요약 듣기</button>
      <button type="button" :disabled="!busy" @click="stop">2. 멈추기</button>
      <button type="button" @click="ctx.toggleOverlay">3. 쉬운 화면 켜기·끄기</button>
    </div>
    <button type="button" @click="explainPage">📖 이 글의 쉬운 말 풀이</button>
    <section v-if="terms" aria-label="쉬운 말 풀이">
      <p role="status">{{ terms.length ? terms.length + '개 표현을 찾았어요.' : '읽은 글에서 사전에 등록된 표현을 찾지 못했어요.' }}</p>
      <ol>
        <li v-for="item in terms" :key="item.term">
          <strong>{{ item.term }}</strong> → {{ item.alternative }}
          <button type="button" :aria-label="item.term + ' 풀이 듣기'" @click="readTerm(item)">듣기</button>
        </li>
      </ol>
      <button type="button" @click="terms = null">풀이 닫기</button>
    </section>
    <p v-if="status" role="status">{{ status }}</p>
    <section v-if="summary" aria-label="쉬운 요약">
      <h3>{{ summary.title }}</h3>
      <ol><li v-for="line in summary.sentences" :key="line">{{ line }}</li></ol>
    </section>
    <p class="sm-note">자연스러운 음성을 만들기 위해 요약문을 음성 서비스에 보내요.</p>
    <section aria-labelledby="sm-search-title">
      <h3 id="sm-search-title">AI에게 질문하기</h3>
      <button type="button" @click="openMicrophone">4. 말로 질문</button>
      <button type="button" @click="openPhonePairing">5. 휴대폰 마이크 연결</button>
      <form class="sm-search" @submit.prevent="ask">
        <label for="sm-query">질문 또는 명령 (예시 3번, 글자 크게, 아래로)</label>
        <input id="sm-query" v-model="query" maxlength="1000" required>
        <button v-if="voiceCommand(query)" type="button" @click="runLocal">화면 명령 실행</button>
        <button type="submit" :disabled="answering">{{ answering ? '답변을 만들고 있어요' : '질문하기' }}</button>
        <button type="button" :disabled="searching" @click="search">네이버에서 검색</button>
      </form>
      <p v-if="answer" role="status" style="white-space: pre-wrap">{{ answer }}</p>
      <p v-if="answerError" role="status">{{ answerError }}</p>
      <button v-if="answer" type="button" @click="readAnswer">답변 듣기</button>
      <button v-if="answer" type="button" @click="stop">읽기 멈추기</button>
      <p v-if="searchStatus" role="status">{{ searchStatus }}</p>
      <section v-if="searchResults?.items.length" aria-label="네이버 검색 결과">
        <h3>{{ searchResults.provider === 'link' ? '네이버 검색 바로가기' : '네이버 검색 결과' }}</h3>
        <ol>
          <li v-for="item in searchResults.items" :key="item.url">
            <a :href="item.url" target="_blank" rel="noopener noreferrer">{{ item.title }}</a>
            <p>{{ item.description }}</p>
          </li>
        </ol>
      </section>
    </section>
  </section>
</template>
