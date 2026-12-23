import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'
import { ref } from 'vue'
import { parse, compileScript } from 'vue/compiler-sfc'

// 실제 setup 함수를 실행하되 외부 서비스와 기기만 대체한다.
const source = readFileSync(new URL('../src/views/RemoteView.vue', import.meta.url), 'utf8')
const script = compileScript(parse(source).descriptor, { id: 'remote' }).content
  .replace(/^import .*$/gm, '').replace('export default', 'const component =')
  .replaceAll('import.meta.env', '({})')

function mount(client, code, mocks = {}) {
  let unmount
  const context = {
    ref, onUnmounted: fn => { unmount = fn }, client, window: {},
    useRoute: () => ({ params: { code } }), useAuthStore: () => ({}),
    location: { protocol: 'https:' }, setTimeout, clearTimeout, AbortController, ...mocks,
  }
  const component = runInNewContext(script + '\ncomponent', context)
  return { view: component.setup({}, { expose() {} }), unmount }
}

test('QR 교체 중 화면을 떠나면 새 연결을 생성하지 않는다', async () => {
  const wait = Promise.withResolvers()
  let created = 0
  const { view, unmount } = mount({ delete: () => wait.promise, post: () => created++ })
  view.session.value = { id: 1 }
  const replacing = view.create()
  unmount()
  wait.resolve()
  await replacing
  assert.equal(created, 0)
})

test('늦은 검색 응답이 새 질문이나 연결 종료 화면을 덮지 않는다', async () => {
  const wait = Promise.withResolvers()
  const { view, unmount } = mount({
    get: () => wait.promise, post: async () => ({ data: { answer: '새 답' } }),
  })
  view.query.value = '검색'
  const pending = view.search()
  view.query.value = '질문'
  await view.ask()
  wait.resolve({ data: { items: ['이전 검색'] } })
  await pending
  assert.equal(view.results.value.length, 0)
  assert.equal(view.answer.value, '새 답')
  await view.close()
  assert.equal(view.answer.value, '')
  unmount()
})

test('음성 변환 도중 휴대폰 화면을 닫으면 전송하지 않는다', async () => {
  const wait = Promise.withResolvers()
  let recorder, sent = 0, stopped = 0
  const { view, unmount } = mount({}, 'pair', {
    navigator: { mediaDevices: { getUserMedia: async () => ({ getTracks: () => [{ stop: () => stopped++ }] }) } },
    MediaRecorder: class { start() { recorder = this } },
    encodeWav: () => wait.promise, FormData, Blob, fetch: async () => sent++,
  })
  view.session.value = { id: 1, whisper: true }
  await view.start()
  const pending = recorder.onstop()
  unmount()
  wait.resolve(new Uint8Array(10))
  await pending
  assert.equal(stopped, 1)
  assert.equal(sent, 0)
})

test('연속 제출은 한 번만 보내고 만료 시 다시 보내지 않는다', async () => {
  let count = 0
  const { view, unmount } = mount({}, 'pair', { fetch: async () => {
    count++
    return { status: 410, json: async () => ({}) }
  } })
  view.session.value = { id: 1 }
  view.dictatedText.value = '7번 클릭'
  await Promise.all([view.sendDictation(), view.sendDictation()])
  await view.sendDictation()
  assert.equal(count, 1)
  assert.equal(view.session.value, null)
  assert.match(view.status.value, /새 QR/)
  unmount()
})
