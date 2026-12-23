import test from 'node:test'
import assert from 'node:assert/strict'
import { voiceCommand } from './voice-command.js'
import { collectPage } from './readable-page.js'
import { validatePageModel } from '../shared/schema.js'
import { JSDOM } from 'jsdom'

test('현재 페이지를 가리키는 요약 요청만 요약 명령으로 처리한다', () => {
  for (const text of ['기사 요약해줘', '이 기사 요약해 줘', '현재 페이지 요약해 줘',
    '지금 화면 요약', '이 사이트 요약해 줘', '여기 내용 요약해 주세요', '요약 듣기']) {
    assert.deepEqual(voiceCommand(text), { action: 'SUMMARIZE' }, text)
  }
  for (const text of ['삼국지 요약해 줘', '요약이 뭐야', '3번 기사 요약해 줘', '삼 번 기사 요약해 줘']) {
    assert.equal(voiceCommand(text), null, text)
  }
})

test('정해진 말만 명령으로 분류하고 질문과 결제 문장은 실행하지 않는다', () => {
  assert.deepEqual(voiceCommand('3번 눌러 줘.'), { action: 'OPEN', target: '3' })
  assert.equal(voiceCommand('글씨 크게').direction, 'in')
  assert.equal(voiceCommand('아래로').direction, 'down')
  for (const s of ['3번 결제해 줘', '글씨 크게 하려면?', '삭제', '']) assert.equal(voiceCommand(s), null)
})

test('제목을 포함한 요약 요청도 PageModel 검사 통과', () => {
  const { window } = new JSDOM('<main><h1>신청 안내</h1><p>준비할 서류를 꼭 확인하세요.</p></main>', {url:'https://example.com/'})
  Object.assign(globalThis, { window, document: window.document, location: window.location })
  for (const el of document.querySelectorAll('h1,p')) {
    el.checkVisibility = () => true
    el.innerText = el.textContent
  }
  const page = collectPage()
  assert.equal(page.blocks[0].level, 1)
  assert.deepEqual(validatePageModel(page).errors, [])
})

test('원래 화면 번호 모드를 명시적으로 켜고 끈다', () => {
  assert.deepEqual(voiceCommand('번호 보여 줘'), { action: 'MODE', value: 'badge' })
  assert.deepEqual(voiceCommand('번호 꺼 줘'), { action: 'MODE', value: 'off' })
  assert.equal(voiceCommand('번호가 뭐야?'), null)
})

test('검색어의 띄어쓰기를 유지하고 뒤로 가기와 질문을 구분한다', () => {
  assert.deepEqual(voiceCommand('기초 연금 검색해 줘.'), { action: 'SEARCH', query: '기초 연금' })
  assert.deepEqual(voiceCommand('뒤로 가 줘'), { action: 'BACK' })
  assert.equal(voiceCommand('뒤로 가는 방법은?'), null)
  assert.equal(voiceCommand('검색해 줘'), null)
})

test('다음 번호와 동의어, 조사, 한국어 수사를 처리한다', () => {
  for (const phrase of ['7번 눌러줘.', '칠 번 클릭해 줘', '7번 버튼을 클릭해 주세요', '7번 선택해줘', '7번 터치해줘', '7번 열어 줘']) {
    assert.deepEqual(voiceCommand(phrase), { action: 'OPEN', target: '7' })
  }
  assert.equal(voiceCommand('십칠 번 클릭해줘').target, '17')
  assert.equal(voiceCommand('7번을 누르면 어떻게 돼?'), null)
  assert.deepEqual(voiceCommand('다음에서 서울 날씨 찾아줘'), {action: 'SEARCH', query: '서울 날씨'})
})

test('서로 다른 숫자를 붙여 뜻하지 않은 번호를 열지 않는다', () => {
  for (const phrase of ['1,2번 클릭해줘', '1 2번 눌러줘', '１，２번 클릭']) {
    assert.equal(voiceCommand(phrase), null)
  }
  assert.equal(voiceCommand('12번, 클릭해 줘').target, '12')
})

test('존댓말과 짧은 검색 요청도 해석하되 설명을 묻는 문장은 실행하지 않는다', () => {
  assert.equal(voiceCommand('요약해 주세요.').action, 'SUMMARIZE')
  assert.equal(voiceCommand('뒤로 가 주세요').action, 'BACK')
  assert.equal(voiceCommand('아래로 내려 주세요').direction, 'down')
  assert.equal(voiceCommand('위로 올려 주세요').direction, 'up')
  assert.equal(voiceCommand('서울 날씨 검색해').query, '서울 날씨')
  assert.equal(voiceCommand('요약해 주세요는 무슨 뜻이야?'), null)
})
