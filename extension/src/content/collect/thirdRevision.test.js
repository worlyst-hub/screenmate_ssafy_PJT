import test from 'node:test'
import assert from 'node:assert/strict'
import { collectPage } from './index.js'
import { loadFixture } from './fixture.js'
import { buildEasyView } from '../view/easyView.js'
import { validatePageModel } from '../../shared/schema.js'

const now = () => new Date('2026-12-15T00:00:00.000Z')

async function collectFixture(t, name) {
  const doc = await loadFixture(t, name)
  const data = await collectPage({ doc, now })
  return { doc, ...data, view: buildEasyView(data.model, data.meta) }
}

function elementIds(doc, ids) {
  return ids.map(id => {
    const tag = doc.getElementById(id).dataset.smId
    assert.ok(tag, `${id}에 수집 ID가 있어야 합니다`)
    return tag
  })
}

test('3차 1: 머리말 검색은 메뉴보다 우선하며 어느 탐색 영역에서도 검색줄에 남는다', async t => {
  for (const [tag, role] of [
    ['header', null], ['footer', null], ['nav', null], ['div', 'banner'],
    ['div', 'contentinfo'], ['div', 'navigation'], ['aside', 'dialog'],
  ]) {
    const doc = await loadFixture(t, 'easy-search-header')
    const header = doc.querySelector('header')
    const wrapper = doc.createElement(tag)
    if (role) wrapper.setAttribute('role', role)
    wrapper.append(...header.childNodes)
    header.replaceWith(wrapper)
    for (const input of doc.querySelectorAll('input')) {
      Object.defineProperty(input, 'value', { get() { assert.fail('검색값을 읽으면 안 됩니다') } })
    }
    const { model, meta } = await collectPage({ doc, now })
    const view = buildEasyView(model, meta)
    const [searchId, submitId] = elementIds(doc, ['header-search', 'header-submit'])
    assert.equal(view.search.id, searchId)
    assert.equal(meta.searchInputId, searchId)
    assert.equal(model.inputs.find(input => input.id === searchId).submit_id, submitId)
    assert.equal(view.search.submitNo, view.dialog.actions.length + 1)
    assert.equal(model.actions[view.search.submitNo - 1].id, submitId)
    assert.ok(!model.nav.some(action => action.id === submitId))
    assert.ok(!view.dialog.actions.some(action => action.id === submitId))
    assert.ok(!view.sections.some(section => section.actions.some(action => action.id === submitId)))
    assert.equal(doc.getElementById('hidden-search').hasAttribute('data-sm-id'), false)
    assert.deepEqual(validatePageModel(model), { ok: true, errors: [] })
  }
})

test('3차 2: 슬라이드 경계를 건너뛰고 숫자 비율 이름 대신 바깥 구역 제목을 쓴다', async t => {
  const { doc, meta, view } = await collectFixture(t, 'easy-slides')
  assert.deepEqual(meta.sections.map(section => section.title), ['생활 안내', '유용한 자료', '바로 가기', '다른 안내'])
  assert.deepEqual(meta.sections[0].actionIds, elementIds(doc, [
    'slide-one', 'slide-two', 'slide-three', 'slide-four', 'keep-next', 'keep-controls',
  ]))
  assert.deepEqual(meta.sections.at(-1).actionIds, elementIds(doc, ['numeric-group']))
  assert.deepEqual(view.sections.map(section => section.title), meta.sections.map(section => section.title))
  assert.ok(view.sections.every(section => !/^\d+\s*\/\s*\d+$/.test(section.title)))
})

test('3차 3: 넘겨 보기 이름·클래스·연결 대상은 번호에서 빼고 일반 링크는 보존한다', async t => {
  const { doc, model, view } = await collectFixture(t, 'easy-slides')
  for (const button of doc.querySelectorAll('.carousel-control')) {
    assert.equal(button.hasAttribute('data-sm-id'), false, button.textContent || button.className)
  }
  const ids = elementIds(doc, ['keep-next', 'keep-controls'])
  assert.ok(ids.every(id => model.actions.some(action => action.id === id)))
  assert.equal(view.sections.flatMap(section => section.actions).length, 9)
  assert.equal(model.actions.length, 9)
})

test('3차 4: 연속된 같은 이름만 합치고 다른 구역 뒤의 같은 이름은 유지한다', async t => {
  const { model, meta, view } = await collectFixture(t, 'easy-adjacent')
  assert.deepEqual(meta.sections.map(section => section.title), ['기사', '생활 도움', '기사'])
  assert.deepEqual(meta.sections.map(section => section.actionIds.length), [2, 2, 1])
  assert.deepEqual(view.sections.map(section => section.kind), ['articles', 'buttons', 'articles'])
  assert.deepEqual(view.sections.flatMap(section => section.actions.map(action => action.id)),
    model.actions.map(action => action.id))
})

test('3차 5: 같은 팝업의 같은 이름은 주소와 요소 종류가 달라도 하나만 남는다', async t => {
  const { doc, model, meta, view } = await collectFixture(t, 'easy-dialogs')
  assert.deepEqual(view.dialog.actions.map(action => action.id), elementIds(doc, [
    'alternate', 'different-name', 'icon-close', 'same-button-one', 'second-link', 'second-close',
  ]))
  for (const id of ['duplicate', 'different-address', 'text-close', 'same-button-two', 'same-name-link']) {
    assert.equal(doc.getElementById(id).hasAttribute('data-sm-id'), false)
  }
  assert.deepEqual(view.dialog.actions.map(action => action.id), meta.dialog.actionIds)
  assert.ok(model.actions.some(action => action.id === doc.getElementById('body-link').dataset.smId))
  assert.deepEqual(await collectPage({ doc, now }), { model, meta })
})

test('3차 6: 목록 제목과 바로 다음 설명을 합치되 숨김·입력값을 제외하고 120자로 자른다', async t => {
  const doc = await loadFixture(t, 'easy-list-siblings')
  for (const input of doc.querySelectorAll('input')) {
    Object.defineProperty(input, 'value', { get() { assert.fail('목록에서도 입력값 접근 금지') } })
  }
  const { model, meta } = await collectPage({ doc, now })
  const list = model.blocks.find(block => block.type === 'list')
  assert.deepEqual(list.items.slice(0, 11), [
    '작업 일정: 월요일 저녁부터 화요일 아침까지',
    '점검 사유: 시설 안전을 확인합니다.',
    '방문 준비: 안내문을 가져오세요.',
    '문의 방법: 안내소에 방문하세요.',
    '상자 제목: 상자 다음 내용',
    '내부 제목: 내부 설명 추가 설명',
    '숨은 설명', '가려진 설명', '다른 항목', '이 항목은 합치지 않습니다.', '입력값 제외',
  ])
  assert.equal(Array.from(list.items.at(-1)).length, 120)
  assert.ok(list.items.at(-1).startsWith('긴 설명: '))
  assert.doesNotMatch(JSON.stringify(model), /숨은 내용|숨길 내용|장식 내용|읽지 않는 값|비밀 입력값|citizen@/)
  const viewList = buildEasyView(model, meta).dialog.blocks.find(block => block.type === 'list')
  assert.deepEqual(viewList.allItems, list.items)
  assert.equal(viewList.hiddenCount, 7)
})

test('3차 7: 처음 보이는 번호를 먼저 채우고 접힌 버튼을 뒤에 두며 재수집·펼침에도 ID를 유지한다', async t => {
  const { doc, model, meta, view } = await collectFixture(t, 'easy-visible-order')
  const visibleIds = elementIds(doc, [
    'close', 'confirm', 'submit',
    ...Array.from({ length: 9 }, (_, index) => `service-${index + 1}`),
    ...Array.from({ length: 5 }, (_, index) => `story-${index + 1}`),
    ...Array.from({ length: 5 }, (_, index) => `read-${index + 1}`),
    'last-action',
  ])
  const foldedIds = elementIds(doc, ['service-10', 'service-11', 'story-6', 'read-6'])
  assert.deepEqual(model.actions.map(action => action.id), [...visibleIds, ...foldedIds])
  assert.deepEqual(view.sections.map(section => section.hiddenCount), [2, 1, 1, 0])
  const visibleNumbers = [
    ...view.dialog.actions.map(action => action.no), view.search.submitNo,
    ...view.sections.flatMap(section => section.actions.filter(action => action.visible).map(action => action.no)),
  ]
  assert.deepEqual(visibleNumbers, Array.from({ length: 23 }, (_, index) => index + 1))
  assert.ok(model.actions.every((action, index) => action.no === index + 1))
  assert.deepEqual(validatePageModel(model), { ok: true, errors: [] })
  const expanded = buildEasyView(model, meta, { expanded: { 0: true, 1: true, 2: true } })
  assert.equal(expanded.hiddenActionCount, 0)
  for (const action of expanded.sections.flatMap(section => section.actions)) {
    assert.equal(model.actions[action.no - 1].id, action.id)
  }
  assert.deepEqual(await collectPage({ doc, now }), { model, meta })
  doc.getElementById('service-1').hidden = true
  const updated = await collectPage({ doc, now })
  const updatedView = buildEasyView(updated.model, updated.meta)
  const numbers = [
    ...updatedView.dialog.actions.map(action => action.no), updatedView.search.submitNo,
    ...updatedView.sections.flatMap(section => section.actions.filter(action => action.visible).map(action => action.no)),
  ]
  assert.deepEqual(numbers, Array.from({ length: numbers.length }, (_, index) => index + 1))
  assert.ok(updated.model.actions.every((action, index) => action.no === index + 1))
  assert.equal(doc.getElementById('service-1').hasAttribute('data-sm-id'), false)
})
