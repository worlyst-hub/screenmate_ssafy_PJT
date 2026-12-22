import test from 'node:test'
import assert from 'node:assert/strict'
import { buildEasyView } from './easyView.js'
import { collectPage } from '../collect/index.js'
import { loadFixture } from '../collect/fixture.js'

function example(count = 0) {
  const actions = Array.from({ length: count }, (_, index) => ({
    id: `a${index + 1}`,
    no: index + 1,
    label: `서비스 ${index + 1}`,
    kind: 'button',
  }))
  return {
    model: {
      title: '메인',
      blocks: [],
      actions,
      inputs: [],
      nav: [],
    },
    meta: {
      host: 'plus.gov.kr',
      siteColor: '#17337a',
      dialog: { blockIds: [], actionIds: [] },
      sections: [{ title: '', actionIds: actions.map(action => action.id) }],
      hidden: { ads: 0 },
    },
  }
}

test('4차 회귀: 단일 버튼 카드 합치기와 목록 미리보기의 실제 글자', () => {
  const { model, meta } = example(2)
  meta.sections = model.actions.map((action, index) => ({ title: `구역 ${index}`, kind: 'buttons', actionIds: [action.id] }))
  model.blocks = [{ id: 'b1', type: 'list', items: ['생활 안내', '신청 안내'] }]
  const cards = buildEasyView(model, meta).home.cards
  assert.equal(cards.find(card => card.title === '그 밖의 바로 가기').count, 2)
  assert.equal(cards.find(card => card.title === '페이지 글').preview, '생활 안내')
  assert.ok(cards.every(card => !card.preview.includes('list')))
})

test('일반적인 제목 앞에는 호스트를 붙이고 고유 제목은 유지한다', () => {
  const { model, meta } = example()
  for (const title of ['메인', '홈', 'Home', 'index', '안내']) {
    assert.equal(buildEasyView({ ...model, title }, meta).header.siteName, `plus.gov.kr · ${title}`)
  }
  model.title = '우리 마을의 새로운 소식'
  assert.equal(buildEasyView(model, meta).header.siteName, model.title)
})

test('팝업 글과 1번 버튼은 일반 구역과 요약에서 제외한다', () => {
  const { model, meta } = example(14)
  model.blocks = [
    { id: 'b1', type: 'heading', text: '팝업 제목', level: 2 },
    { id: 'b2', type: 'paragraph', text: '팝업 안내입니다.' },
    { id: 'b3', type: 'heading', text: '본문 제목', level: 1 },
    { id: 'b4', type: 'paragraph', text: '본문 첫 문장. 두 번째 문장. 세 번째 문장. 네 번째 문장.' },
  ]
  meta.dialog = { blockIds: ['b1', 'b2'], actionIds: ['a1'] }
  const view = buildEasyView(model, meta)
  assert.equal(view.dialog.actions[0].no, 1)
  assert.equal(view.dialog.title, '알림 · 팝업 제목')
  assert.deepEqual(view.dialog.blocks.map(block => block.id), ['b2'])
  assert.deepEqual(view.blocks.map(block => block.id), ['b3', 'b4'])
  assert.equal(view.sections[0].actions.length, 13)
  assert.equal(view.sections[0].actions.filter(action => action.visible).length, 9)
  assert.deepEqual(view.summary, {
    source: 'page',
    title: '본문 제목',
    text: '본문 첫 문장. 두 번째 문장. 세 번째 문장.',
  })
})

test('30개 버튼은 구역마다 앞 9개씩 보이고 구역별로 펼친다', () => {
  const { model, meta } = example(30)
  meta.sections = [
    { title: '', actionIds: model.actions.slice(0, 8).map(action => action.id) },
    { title: '생활 서비스', actionIds: model.actions.slice(8, 20).map(action => action.id) },
    { title: '추가 서비스', actionIds: model.actions.slice(20).map(action => action.id) },
  ]
  const original = JSON.stringify({ model, meta })
  const view = buildEasyView(model, meta)
  assert.equal(view.sections[0].title, '바로 가기')
  assert.deepEqual(view.sections.map(section => section.hiddenCount), [0, 3, 1])
  assert.equal(view.sections.flatMap(section => section.actions).filter(action => action.visible).length, 26)
  const partial = buildEasyView(model, meta, { expanded: { 2: true } })
  assert.deepEqual(partial.sections.map(section => section.hiddenCount), [0, 3, 0])
  const expanded = buildEasyView(model, meta, { expanded: { 1: true, 2: true } })
  assert.equal(expanded.sections.flatMap(section => section.actions).filter(action => action.visible).length, 30)
  assert.deepEqual(expanded.sections.flatMap(section => section.actions).map(action => action.no),
    Array.from({ length: 30 }, (_, index) => index + 1))
  assert.equal(JSON.stringify({ model, meta }), original)
})

test('민감 입력칸은 잠그고 모든 입력값은 접근하거나 결과에 복사하지 않는다', () => {
  const { model, meta } = example(1)
  model.inputs = [
    { id: 'i1', kind: 'password', label: '비밀번호', sensitive: true },
    { id: 'i2', kind: 'text', label: '카드번호', sensitive: true },
    { id: 'i3', kind: 'search', label: '검색어', sensitive: false, submit_id: 'a1' },
  ]
  for (const input of model.inputs) {
    Object.defineProperty(input, 'value', {
      enumerable: true,
      get() {
        assert.fail('입력값을 읽으면 안 됩니다')
      },
    })
  }
  const view = buildEasyView(model, meta)
  assert.ok(view.inputs.slice(0, 2).every(input => input.locked))
  assert.equal(view.inputs[0].note, '이 칸은 원래 화면에서 직접 입력해 주세요')
  assert.ok(view.inputs.every(input => !('value' in input)))
  assert.equal(view.inputs[2].submitNo, 1)
  assert.doesNotMatch(JSON.stringify(view), /"value"/)
})

test('요약은 첫 문단 150자 이내이고 문단이 없으면 표시하지 않는다', () => {
  const { model, meta } = example()
  assert.equal(buildEasyView(model, meta).summary, null)
  model.blocks = [{ id: 'b1', type: 'paragraph', text: '긴 안내 문장입니다. '.repeat(50) }]
  const short = buildEasyView(model, meta).summary
  assert.equal(short.text, '긴 안내 문장입니다. 긴 안내 문장입니다. 긴 안내 문장입니다.')
  model.blocks[0].text = '가'.repeat(200)
  assert.equal(buildEasyView(model, meta).summary.text.length, 150)
  meta.dialog.blockIds = ['b1']
  assert.equal(buildEasyView(model, meta).summary, null)
})

test('글 블록은 문단 120자, 목록 5개, 표 5행과 그림 설명을 제공한다', () => {
  const { model, meta } = example()
  model.blocks = [
    { id: 'b1', type: 'paragraph', text: '가'.repeat(200) },
    { id: 'b2', type: 'list', items: Array.from({ length: 9 }, (_, index) => `항목 ${index}`) },
    { id: 'b3', type: 'table', rows: Array.from({ length: 8 }, () => ['항목', '설명']) },
    { id: 'b4', type: 'image', alt: '방문 절차 안내' },
  ]
  const { blocks } = buildEasyView(model, meta)
  assert.equal(blocks[0].text.length, 120)
  assert.equal(blocks[0].fullText.length, 200)
  assert.equal(blocks[0].truncated, true)
  assert.equal(blocks[1].items.length, 5)
  assert.equal(blocks[1].allItems.length, 9)
  assert.equal(blocks[1].hiddenCount, 4)
  assert.equal(blocks[2].rows.length, 5)
  assert.equal(blocks[3].text, '[그림] 방문 절차 안내')
})

test('메뉴는 처음 접히며 광고 안내는 센 개수만 표시한다', () => {
  const { model, meta } = example(2)
  model.nav = [{ id: 'n1', label: '처음으로' }]
  const view = buildEasyView(model, meta)
  assert.equal(view.dialog, null)
  assert.equal(view.nav.expanded, false)
  assert.equal(view.nav.title, '사이트 메뉴')
  assert.equal(view.nav.actions[0].no, 3)
  assert.equal(view.hiddenNote, '')
  meta.hidden.ads = 3
  assert.equal(buildEasyView(model, meta).hiddenNote, '광고 3개는 접어 뒀어요')
})

test('첫 안전한 검색칸만 올리고 연결 버튼은 구역별 9개와 따로 센다', () => {
  const { model, meta } = example(30)
  model.inputs = [
    { id: 'i1', kind: 'search', label: '민감 검색', sensitive: true },
    { id: 'i2', kind: 'search', label: '서류 찾기', submit_id: 'a30' },
    { id: 'i3', kind: 'search', label: '다른 검색', submit_id: 'a20' },
  ]
  const view = buildEasyView(model, meta)
  assert.deepEqual(view.search, { id: 'i2', label: '서류 찾기', submitNo: 30 })
  assert.equal(view.sections.flatMap(section => section.actions).some(action => action.id === 'a30'), false)
  assert.equal(view.sections[0].actions.filter(action => action.visible).length, 9)
  assert.equal(view.hiddenActionCount, 20)
  assert.equal(view.hiddenNote, '버튼 20개는 접어 뒀어요')
  assert.equal(buildEasyView(model, meta, { expanded: { 0: true } }).hiddenActionCount, 0)
})

test('검색 전용 구역은 제거하고 연결 버튼이 없어도 검색칸 ID를 유지한다', () => {
  const { model, meta } = example(1)
  model.inputs = [{ id: 'i1', kind: 'search', label: '', submit_id: 'a1' }]
  assert.deepEqual(buildEasyView(model, meta).sections, [])
  model.inputs[0].submit_id = '없는버튼'
  assert.deepEqual(buildEasyView(model, meta).search, { id: 'i1', label: '검색어', submitNo: null })
  model.inputs[0].sensitive = true
  assert.equal(buildEasyView(model, meta).search, null)
})

test('연속된 단일 버튼 구역만 읽을거리로 합치며 원래 번호와 ID를 보존한다', () => {
  const { model, meta } = example(7)
  meta.sections = [
    { title: '첫 기사', actionIds: ['a1'] },
    { title: '둘째 기사', actionIds: ['a2'] },
    { title: '서비스', actionIds: ['a3', 'a4'] },
    { title: '단독 구역', actionIds: ['a5'] },
    { title: '', actionIds: ['a6'] },
    { title: '마지막 구역', actionIds: ['a7'] },
  ]
  const original = JSON.stringify({ model, meta })
  const view = buildEasyView(model, meta)
  assert.deepEqual(view.sections.map(section => section.title),
    ['읽을거리', '서비스', '단독 구역', '바로 가기', '마지막 구역'])
  assert.equal(view.sections[0].kind, 'articles')
  assert.deepEqual(view.sections[0].actions.map(({ id, no, label }) => ({ id, no, label })), [
    { id: 'a1', no: 1, label: '첫 기사' },
    { id: 'a2', no: 2, label: '둘째 기사' },
  ])
  assert.equal(view.sections[2].kind, 'buttons')
  assert.equal(JSON.stringify({ model, meta }), original)
})

test('합친 기사는 처음 5개만 표시하고 구역 펼침에 따라 숨긴 수를 다시 센다', () => {
  const { model, meta } = example(15)
  meta.sections = model.actions.map(action => ({ title: `기사 ${action.no}`, actionIds: [action.id] }))
  meta.hidden.ads = 2
  const view = buildEasyView(model, meta)
  assert.equal(view.sections.length, 1)
  assert.equal(view.sections[0].hiddenCount, 10)
  assert.equal(view.hiddenNote, '광고 2개, 버튼 10개는 접어 뒀어요')
  const expanded = buildEasyView(model, meta, { expanded: { 0: true } })
  assert.equal(expanded.sections[0].actions.filter(action => action.visible).length, 15)
  assert.equal(expanded.hiddenActionCount, 0)
})

async function fixtureView(t, name, options) {
  const doc = await loadFixture(t, name)
  const data = await collectPage({ doc })
  return { doc, ...data, view: buildEasyView(data.model, data.meta, options) }
}

test('2차 1: 수집한 번호와 ID가 팝업, 검색, 구역 순서로 그대로 이어진다', async t => {
  const { model, view } = await fixtureView(t, 'easy-order')
  const actions = [...view.dialog.actions, ...view.sections.flatMap(section => section.actions)]
  assert.deepEqual([view.dialog.actions.map(action => action.no), view.search.submitNo,
    view.sections.flatMap(section => section.actions.map(action => action.no))], [[1, 2], 3, [4, 5, 6, 7, 8]])
  for (const action of actions) assert.equal(model.actions[action.no - 1].id, action.id)
})

test('5차 반영: 화면 도구를 뺀 사이트 메뉴와 머리말 검색을 유지한다', async t => {
  const { doc, model, view } = await fixtureView(t, 'easy-order')
  assert.equal(view.nav.expanded, false)
  assert.equal(view.nav.actions.length, 12)
  assert.match(view.home.hiddenNote, /화면 도구 4개/)
  assert.equal(view.search.id, doc.getElementById('header-search').dataset.smId)
  assert.deepEqual(view.nav.actions.map(action => action.id), model.nav.map(action => action.id))
  assert.ok(view.sections.every(section => section.actions.every(action => !view.nav.actions.some(nav => nav.id === action.id))))
})

test('2차 3: 앞 구역의 개수와 무관하게 각 구역에 9개씩 표시하고 따로 펼친다', async t => {
  const { model, meta, view } = await fixtureView(t, 'easy-groups')
  assert.deepEqual(view.sections.slice(0, 2).map(section => section.actions.filter(action => action.visible).length), [9, 9])
  assert.deepEqual(view.sections.slice(0, 2).map(section => section.hiddenCount), [2, 1])
  const expanded = buildEasyView(model, meta, { expanded: { 0: true } })
  assert.deepEqual(expanded.sections.slice(0, 2).map(section => section.hiddenCount), [0, 1])
  assert.deepEqual(expanded.sections.flatMap(section => section.actions.map(action => action.no)).sort((a, b) => a - b),
    model.actions.map(action => action.no))
})

test('2차 4: 상자별 이름을 유지하고 연속된 같은 이름의 상자는 합친다', async t => {
  const { view } = await fixtureView(t, 'easy-groups')
  assert.deepEqual(view.sections.map(section => section.title), [
    '방문 서비스', '상담 서비스', '분류', '기사', '바로 가기', '같은 이름',
    '상자 제목', '상자 이름', '직접 붙인 제목', '기사', '짧은 링크와 긴 링크가 반반', '긴 버튼',
  ])
  assert.equal(view.sections.filter(section => section.title === '같은 이름').length, 1)
  assert.doesNotMatch(JSON.stringify(view.sections), /읽을거리|이 페이지의 버튼|오늘 날씨/)
})

test('2차 5: 긴 링크 구역은 처음 5개 기사와 더 보기 2개로 나눈다', async t => {
  const { model, meta, view } = await fixtureView(t, 'easy-groups')
  const section = view.sections[3]
  assert.equal(section.kind, 'articles')
  assert.equal(section.actions.filter(action => action.visible).length, 5)
  assert.equal(section.hiddenCount, 2)
  const expanded = buildEasyView(model, meta, { expanded: { 3: true } })
  assert.equal(expanded.sections[3].actions.filter(action => action.visible).length, 7)
  assert.equal(expanded.sections[3].hiddenCount, 0)
  assert.deepEqual(expanded.sections[3].actions.map(action => action.id), meta.sections[3].actionIds)
  assert.ok(view.sections.slice(-2).every(item => item.kind === 'buttons'))
})

test('2차 6: 허용된 본문만 요약하며 유효한 후보가 없으면 null이다', async t => {
  const { doc, view } = await fixtureView(t, 'easy-summary')
  assert.equal(view.summary.title, '방문 준비 안내')
  assert.equal(view.summary.text, '방문하실 때 필요한 서류와 이용 가능한 시간을 미리 확인해 주세요. 담당자가 차례로 안내해 드립니다. 신청 내용을 확인해 주세요.')
  assert.ok(view.summary.text.length <= 150)
  doc.getElementById('summary-body').remove()
  const empty = await collectPage({ doc })
  assert.equal(buildEasyView(empty.model, empty.meta).summary, null)
  assert.ok(empty.model.blocks.some(block => block.type === 'paragraph'))
})

test('2차 7: 팝업 이름에 제목·순번을 붙이지 않고 수집에서 제거한 중복을 되살리지 않는다', async t => {
  const { model, meta, view } = await fixtureView(t, 'easy-dialogs')
  assert.equal(view.dialog.actions.length, 6)
  assert.deepEqual(view.dialog.actions.map(action => action.id), meta.dialog.actionIds)
  assert.equal(view.dialog.actions.filter(action => action.label === '닫기').length, 2)
  assert.ok(view.dialog.actions.every(action => !/\(|번째/.test(action.label)))
  assert.equal(view.sections.flatMap(section => section.actions).length, model.actions.length - 6)
})

test('2차 8: 팝업 목록은 제목과 아래 줄 설명을 함께 보여 주고 120자 제한을 유지한다', async t => {
  const { view } = await fixtureView(t, 'easy-dialogs')
  const list = view.dialog.blocks.find(block => block.type === 'list')
  assert.equal(list.items[0], '작업 일정: 수요일 저녁부터 목요일 아침까지')
  assert.equal(list.items[1], '점검 사유: 안내 장비를 교체하고 안전 상태를 확인합니다.')
  assert.equal(Array.from(list.items[2]).length, 120)
  assert.deepEqual(list.items, list.allItems)
  assert.doesNotMatch(JSON.stringify(list), /숨은 글자|보조 장식|읽으면 안 되는 값/)
})

test('2차 9: 화면 모델 생성은 수집한 사이트 색과 원본 데이터를 바꾸지 않는다', async t => {
  const doc = await loadFixture(t, 'easy-colors')
  const { model, meta } = await collectPage({ doc })
  const original = JSON.stringify({ model, meta })
  const first = buildEasyView(model, meta)
  const alternative = buildEasyView(model, { ...meta, siteColor: '#245688' })
  assert.deepEqual(first, alternative)
  assert.equal(JSON.stringify({ model, meta }), original)
})

test('T-29 더 보기 안: 긴 제목 묶음은 한 줄에 하나, 링크 점 목록은 번호 버튼, 빈 제목 블록은 뺀다', () => {
  const stories = ['길고양이 새끼인 줄 알고 데려간 동물의 정체', '노년기 운동은 젊을 때처럼 하면 안 되는 이유', '한 사람의 모든 것을 보는 건 가능할까']
  const actions = [
    ...stories.map((label, i) => ({ id: `s${i}`, no: i + 1, kind: 'link', label })),
    ...['지도', '메일', '카페'].map((label, i) => ({ id: `m${i}`, no: i + 4, kind: 'link', label })),
    ...['가상 상품 겨울 패딩 바지 여성용 기모 안감', '가상 상품 전기 유리 주전자 대용량 3.5리터', '가상 상품 휴대용 온풍기 미니 사무실용']
      .map((label, i) => ({ id: `p${i}`, no: i + 7, kind: 'link', label })),
  ]
  const model = { title: '가상 포털', actions, inputs: [], nav: [], blocks: [
    { id: 'b1', type: 'list', items: stories.map(title => `${title} 가상출판`) },
    { id: 'b2', type: 'heading', text: '실시간', level: 2 },
    { id: 'b3', type: 'heading', text: '오늘의 포토', level: 2 },
  ] }
  const meta = { host: 'portal.test', dialog: { blockIds: [], actionIds: [] }, hidden: {}, sections: [
    { title: '서비스', actionIds: ['m0', 'm1', 'm2'] },
    { title: '읽을거리', actionIds: ['p0', 'p1', 'p2'] },
  ] }
  const home = buildEasyView(model, meta)
  const pageCard = home.categories.find(card => card.title === '페이지 글')
  assert.deepEqual(pageCard.groups[0].actions.map(action => action.id), ['s0', 's1', 's2'])
  assert.deepEqual(pageCard.blocks, [], '제목만 남은 블록은 그리지 않는다')
  const kindOf = key => buildEasyView(model, meta, { screen: { section: key } }).detail.groups[0].kind
  assert.equal(kindOf(pageCard.key), 'articles')
  assert.equal(kindOf(home.categories.find(card => card.title === '읽을거리').key), 'articles')
  assert.notEqual(kindOf(home.categories.find(card => card.title === '서비스').key), 'articles')
})
