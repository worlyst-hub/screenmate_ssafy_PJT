import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { createHash } from 'node:crypto'
import { setTimeout as wait } from 'node:timers/promises'
import { JSDOM } from 'jsdom'
import { collectPage, collectPageModel } from './index.js'
import { isVisible } from './visible.js'
import { isNoise } from './noise.js'
import { findMainRoot } from './root.js'
import { getLabel } from './label.js'
import { maskText } from './mask.js'
import { pickSiteColor, contrastRatio } from './color.js'
import { observePage } from './observe.js'
import { validatePageModel } from '../../shared/schema.js'
import { loadFixture, mockPseudoStyles } from './fixture.js'

function createDocument(t, html) {
  const dom = new JSDOM(html, { url: 'https://example.test/page?query=private#secret' })
  t.after(() => dom.window.close())
  mockPseudoStyles(dom.window)

  // jsdom은 배치 계산을 하지 않으므로 실제 표시 크기만 대신 제공한다.
  const rect = function () {
    const width = Number(this.getAttribute('width') ?? 100)
    const height = Number(this.getAttribute('height') ?? 60)
    const left = Number(this.getAttribute('data-left') ?? 0)
    const top = Number(this.getAttribute('data-top') ?? 0)
    return { width, height, left, top, right: left + width, bottom: top + height }
  }
  dom.window.Element.prototype.getBoundingClientRect = rect
  dom.window.Element.prototype.getClientRects = function () {
    return [rect.call(this)]
  }
  return dom.window.document
}

async function fixture(t, name) {
  const html = await readFile(new URL(`./fixtures/${name}.html`, import.meta.url), 'utf8')
  return createDocument(t, html)
}

function collect(doc) {
  return collectPageModel({ doc, now: () => new Date('2026-12-14T00:00:00.000Z') })
}

test('화면 정보: 공공 안내의 색과 제목별 구역을 스키마 밖에 제공한다', async t => {
  const doc = await fixture(t, 'public')
  const { model, meta } = await collectPage({ doc })
  assert.deepEqual(validatePageModel(model), { ok: true, errors: [] })
  assert.ok(contrastRatio(meta.siteColor, '#ffffff') >= 4.5)
  assert.equal(meta.host, 'example.test')
  assert.equal('meta' in model, false)
  const section = meta.sections.find(item => item.title === '기초연금 안내')
  assert.equal(section.actionIds.length, 2)
  assert.deepEqual(meta.sections.flatMap(item => item.actionIds),
    model.actions.filter(action => !meta.dialog.actionIds.includes(action.id)).map(action => action.id))
  assert.equal(meta.hidden.ads, 0)
})

test('화면 정보: 모든 팝업 글과 버튼은 일반 구역과 분리된다', async t => {
  const doc = await fixture(t, 'dialogs')
  const { model, meta } = await collectPage({ doc })
  const ids = ['dialog-close', 'dialog-link', 'alert-close', 'modal-close', 'fixed-close']
    .map(id => doc.getElementById(id).dataset.smId)
  assert.deepEqual(meta.dialog.actionIds, ids)
  assert.equal(model.actions[0].no, 1)
  assert.ok(meta.dialog.blockIds.length >= 5)
  assert.ok(meta.sections.every(section => section.actionIds.every(id => !ids.includes(id))))
  assert.ok(meta.sections.every(section => section.title === '바로 가기'))
})

test('화면 정보: 포털의 광고 상자를 세고 버튼 순서와 검색 연결을 유지한다', async t => {
  const doc = await fixture(t, 'portal')
  const { model, meta } = await collectPage({ doc })
  assert.equal(meta.hidden.ads, 1)
  assert.ok(contrastRatio(meta.siteColor, '#ffffff') >= 4.5)
  assert.deepEqual(meta.sections.flatMap(section => section.actionIds),
    model.actions.filter(action => action.id !== model.inputs[0].submit_id).map(action => action.id))
  assert.ok(meta.sections.some(section => section.title === '바로 가기'))
  assert.ok(model.actions.some(action => action.id === model.inputs[0].submit_id))
})

test('광고 개수는 중첩 광고와 숨은 광고, 쿠키 배너를 중복으로 세지 않는다', async t => {
  const doc = createDocument(t, `
    <main><h1>안내</h1><p>여기는 본문입니다.</p></main>
    <aside class="ad-box"><div class="ad-inner">광고 내용</div></aside>
    <div hidden class="ad-box">숨은 광고</div>
    <div class="cookie-banner">쿠키 동의</div>
    <span>AD</span><div><a href="/ad">협찬 상품</a></div>
  `)
  const { meta } = await collectPage({ doc })
  assert.equal(meta.hidden.ads, 2)
})

for (const name of ['portal', 'public', 'news', 'form']) {
  test(`${name}: 스키마, 제외 영역, 실제 꼬리표와 재수집 안정성`, async t => {
    const doc = await fixture(t, name)
    const model = await collect(doc)
    assert.deepEqual(validatePageModel(model), { ok: true, errors: [] })
    assert.equal(model.url, 'https://example.test/page')
    assert.equal(model.captured_at, '2026-12-14T00:00:00.000Z')
    assert.match(model.content_hash, /^[a-f0-9]{64}$/)
    assert.ok(model.blocks.length > 0)
    assert.ok(model.actions.length > 0)
    assert.doesNotMatch(JSON.stringify(model), /제외|secret123|1234567890123456/)
    const ids = new Set()
    for (const item of [...model.blocks, ...model.actions, ...model.inputs, ...model.nav]) {
      const elements = doc.querySelectorAll(`[data-sm-id="${item.id}"]`)
      assert.equal(elements.length, 1)
      assert.ok(!ids.has(item.id))
      ids.add(item.id)
    }
    assert.deepEqual((await collect(doc)), model)
  })
}

test('포털의 240개 링크는 본문 우선 200개로 제한하고 문서 순서대로 번호를 매긴다', async t => {
  const doc = await fixture(t, 'portal')
  doc.querySelector('main ul').insertAdjacentHTML('beforeend', Array.from({ length: 180 }, (_, i) =>
    `<li><a href="/service/${i + 61}">마을 서비스 ${i + 61}</a></li>`).join(''))
  assert.equal(doc.querySelectorAll('main li a').length, 240)
  const model = await collect(doc)
  assert.equal(model.actions.length, 200)
  assert.deepEqual(model.actions.map(action => action.no), Array.from({ length: 200 }, (_, i) => i + 1))
  assert.ok(model.actions.every(action => doc.querySelector(`main [data-sm-id="${action.id}"]`)))
  assert.deepEqual(model.nav.map(item => item.label), ['편지함', '날씨', '아래 안내'])
  assert.ok(model.nav.every(item => item.id.startsWith('n')))
  assert.equal(model.blocks.filter(block => block.type === 'list').length, 0)
  assert.equal(model.inputs[0].submit_id, doc.getElementById('search-submit').dataset.smId)
})

test('본문 제목으로 중복 이름을 구분하고 목록·표·이미지를 한 번씩 읽는다', async t => {
  const doc = await fixture(t, 'public')
  const model = await collect(doc)
  assert.ok(model.actions.some(action => action.label === '기초연금 안내 · 더보기'))
  assert.ok(model.actions.some(action => action.label === '주거 지원 안내 · 더보기'))
  assert.ok(model.actions.some(action => action.label === '안내 그림 보기'))
  assert.ok(model.actions.some(action => action.label === '로그인'))
  assert.ok(!model.actions.some(action => action.label === '이름으로 찾는 도움말'))
  assert.deepEqual(model.blocks.find(block => block.type === 'list').items,
    ['신분 확인 서류', '신청서 한 부', '주소 확인 서류'])
  assert.equal(model.blocks.filter(block => block.type === 'table').length, 1)
  assert.equal(model.blocks.filter(block => block.type === 'image').length, 1)
  assert.equal(model.blocks.find(block => block.type === 'image').alt, '안내소 방문 절차')
})

test('모든 입력값의 접근을 막아도 이름·민감 여부·검색 제출 연결을 수집한다', async t => {
  const doc = await fixture(t, 'form')
  for (const el of doc.querySelectorAll('input, textarea, select')) {
    Object.defineProperty(el, 'value', {
      get() {
        assert.fail('입력값을 읽으면 안 됩니다')
      },
    })
  }
  const model = await collect(doc)
  const inputFor = id => model.inputs.find(input => input.id === doc.getElementById(id).dataset.smId)
  assert.equal(inputFor('password').kind, 'password')
  for (const id of ['password', 'card-number', 'resident', 'account', 'security']) {
    assert.equal(inputFor(id).sensitive, true)
  }
  assert.equal(inputFor('find').kind, 'search')
  assert.equal(inputFor('find').label, '서비스 검색')
  assert.equal(inputFor('find').submit_id, doc.getElementById('find-submit').dataset.smId)
  assert.equal(inputFor('memo').label, '신청 메모')
  assert.ok(model.inputs.some(input => input.label === '신청자 이름'))
  const json = JSON.stringify(model)
  for (const value of ['010-1234-5678', 'abc@example.com', '900101-1234567', '1234-5678-9012-3456']) {
    assert.ok(!json.includes(value))
  }
  assert.match(json, /\*\*\*/)
})

test('개인정보는 제목·블록·버튼·입력칸·메뉴 이름 모두에서 가린다', async t => {
  const doc = createDocument(t, `
    <title>abc@example.com</title>
    <header><a href="/">900101-1234567</a></header>
    <main>
      <h1>010-1234-5678</h1>
      <button>abc@example.com</button>
      <input aria-label="010-1234-5678">
      <ul><li>900101-1234567</li></ul>
      <table><tr><td>1234 5678 9012 3456</td></tr></table>
      <img alt="abc@example.com" width="80" height="80">
    </main>
  `)
  const json = JSON.stringify(await collect(doc))
  assert.doesNotMatch(json, /abc@example|010-1234|900101|1234 5678/)
  assert.equal(maskText('문의 02-123-4567 / +82 10 1234 5678'), '문의 **-***-**** / *** ** **** ****')
})

test('요소 추가·숨김·삭제 후 새 번호가 충돌하지 않고 쓰지 않는 꼬리표를 지운다', async t => {
  const doc = createDocument(t, '<main><h1>안내</h1><button id="keep">유지</button><button id="hide">숨김</button></main>')
  await collect(doc)
  const keepId = doc.getElementById('keep').dataset.smId
  doc.querySelector('main').insertAdjacentHTML('afterbegin', '<button id="new">새 버튼</button>')
  doc.getElementById('hide').hidden = true
  const model = await collect(doc)
  assert.equal(doc.getElementById('keep').dataset.smId, keepId)
  assert.notEqual(doc.getElementById('new').dataset.smId, keepId)
  assert.equal(doc.getElementById('hide').hasAttribute('data-sm-id'), false)
  assert.deepEqual(model.actions.map(action => action.label), ['새 버튼', '유지'])
  doc.getElementById('new').remove()
  assert.equal((await collect(doc)).actions[0].id, keepId)
})

test('대체 이름도 광고 조상 안의 글자는 읽지 않고 길이 제한 전에 개인정보를 가린다', async t => {
  const doc = createDocument(t, `
    <aside class="ads"><span id="ad-label">제외대체이름</span></aside>
    <main>
      <button aria-labelledby="ad-label" title="정상 이름"></button>
      <a href="/image"><span class="ads"><img alt="제외그림이름"></span></a>
      <button>${'가'.repeat(75)} abc@example.com</button>
    </main>
  `)
  const model = await collect(doc)
  assert.doesNotMatch(JSON.stringify(model), /제외|abc/)
  assert.equal(model.actions[0].label, '정상 이름')
  assert.equal(model.actions.length, 2)
})

test('주입한 보임 함수가 조상을 검사하지 않아도 숨은 하위 영역은 제외한다', async t => {
  const doc = createDocument(t, '<main><h1>안내</h1><div hidden><button>제외버튼</button></div><button>보이는 버튼</button></main>')
  const model = await collectPageModel({ doc, isVisible: el => !el.hidden })
  assert.deepEqual(model.actions.map(action => action.label), ['보이는 버튼'])
})

test('보임 판정은 조상 숨김·영역 크기·문서 밖을 확인한다', t => {
  const doc = createDocument(t, '<main><div><span>대상</span></div></main>')
  const parent = doc.querySelector('div')
  const el = doc.querySelector('span')
  assert.equal(isVisible(el), true)
  for (const style of ['display:none', 'visibility:hidden', 'opacity:0']) {
    parent.setAttribute('style', style)
    assert.equal(isVisible(el), false)
  }
  parent.removeAttribute('style')
  parent.hidden = true
  assert.equal(isVisible(el), false)
  parent.hidden = false
  parent.setAttribute('aria-hidden', 'true')
  assert.equal(isVisible(el), false)
  parent.removeAttribute('aria-hidden')
  el.setAttribute('width', '0')
  assert.equal(isVisible(el), false)
  el.setAttribute('width', '100')
  el.setAttribute('data-left', '-200')
  assert.equal(isVisible(el), false)
  el.setAttribute('data-left', '5000')
  assert.equal(isVisible(el), false)
  el.setAttribute('data-left', '0')
  el.setAttribute('data-top', '900')
  Object.defineProperty(doc.documentElement, 'scrollHeight', { value: 2000 })
  assert.equal(isVisible(el), true)
  el.setAttribute('data-top', '2100')
  assert.equal(isVisible(el), false)
})

test('본문은 보이는 의미 영역, 글자가 많은 자식 블록, body 순으로 찾는다', t => {
  const doc = createDocument(t, `
    <div class="ad-box"><main>광고 안 본문</main></div>
    <main hidden>숨은 본문</main>
    <article id="first">첫 기사</article><main id="later">뒤 본문</main>
  `)
  assert.equal(findMainRoot(doc, isVisible).id, 'first')
  doc.body.innerHTML = '<div>짧음</div><section id="large">아주 긴 설명을 담은 본문 영역입니다.</section>'
  assert.equal(findMainRoot(doc, isVisible).id, 'large')
  doc.body.innerHTML = '<button>누르기</button>'
  assert.equal(findMainRoot(doc, isVisible), doc.body)
})

test('버튼 이름은 보이는 글자부터 대체 이름 순서로 찾고 80자로 제한한다', t => {
  const doc = createDocument(t, `
    <span id="reference">참조 이름</span>
    <button aria-label="접근 이름" aria-labelledby="reference" title="제목 이름">
      보이는 이름<span hidden>숨은 이름</span>
    </button>
  `)
  const button = doc.querySelector('button')
  assert.equal(getLabel(button), '보이는 이름')
  button.replaceChildren()
  assert.equal(getLabel(button), '접근 이름')
  button.removeAttribute('aria-label')
  assert.equal(getLabel(button), '참조 이름')
  button.removeAttribute('aria-labelledby')
  assert.equal(getLabel(button), '제목 이름')
  button.removeAttribute('title')
  button.innerHTML = '<img alt="그림 이름">'
  assert.equal(getLabel(button), '그림 이름')
  button.textContent = '가'.repeat(100)
  assert.equal(getLabel(button).length, 80)
})

test('광고 이름과 광고 표시 상자는 제외하지만 일반 단어는 유지한다', t => {
  const doc = createDocument(t, '<div></div>')
  const el = doc.querySelector('div')
  for (const name of ['ad-slot', 'ads', 'advertisement', 'banner-top', 'sponsor', 'cookieBox', 'consent', 'gdpr', '광고']) {
    el.className = name
    assert.equal(isNoise(el), true, name)
  }
  for (const name of ['header', 'downloads', 'shadow', 'address']) {
    el.className = name
    assert.equal(isNoise(el), false, name)
  }
  el.innerHTML = '<small>광고</small><p>광고 본문</p>'
  assert.equal(isNoise(el), true)
})

test('블록은 중복·조작 글자를 빼고 목록 20개, 표 20×8칸, 문단 1000자로 제한한다', async t => {
  const doc = createDocument(t, `
    <main>
      <h1>길이 제한</h1>
      <p>같은 문장</p><p>같은 문장</p>
      <p><a href="/action">조작만 있는 문장</a></p>
      <div>자기 글자가 스무 자 이상인 잎 요소의 안내 문장입니다.</div>
      <p>${'가'.repeat(1100)}</p>
      <ul>${Array.from({ length: 25 }, (_, i) => `<li><p>준비 서류 ${i}</p></li>`).join('')}</ul>
      <table>${Array.from({ length: 25 }, () => `<tr>${'<td>안내</td>'.repeat(10)}</tr>`).join('')}</table>
      <img alt="작은 아이콘" width="20" height="20">
    </main>
  `)
  const model = await collect(doc)
  assert.equal(model.blocks.filter(block => block.text === '같은 문장').length, 1)
  assert.ok(!model.blocks.some(block => block.text === '조작만 있는 문장'))
  assert.ok(model.blocks.some(block => block.text?.startsWith('자기 글자')))
  assert.equal(model.blocks.find(block => block.text?.startsWith('가')).text.length, 1000)
  assert.equal(model.blocks.find(block => block.type === 'list').items.length, 20)
  const table = model.blocks.find(block => block.type === 'table')
  assert.equal(table.rows.length, 20)
  assert.ok(table.rows.every(row => row.length === 8))
  assert.equal(model.blocks.filter(block => block.type === 'image').length, 0)
  assert.ok(!model.blocks.some(block => block.text?.startsWith('준비 서류')))
})

test('블록 200개와 메뉴 30개 제한에서도 버튼 수집은 계속한다', async t => {
  const doc = createDocument(t, `
    <nav>${Array.from({ length: 35 }, (_, i) => `<a href="/${i}">메뉴 ${i}</a>`).join('')}</nav>
    <main>${Array.from({ length: 210 }, (_, i) => `<p>본문 ${i}</p>`).join('')}<button>마지막 버튼</button></main>
  `)
  const model = await collect(doc)
  assert.equal(model.blocks.length, 200)
  assert.equal(model.nav.length, 30)
  assert.equal(model.actions[0].label, '마지막 버튼')
})

test('제목 대체와 SHA-256은 본문 변경에 따라 갱신된다', async t => {
  const doc = createDocument(t, '<main><h1>대체 제목</h1><p>본문</p><button>조작</button></main>')
  const first = await collect(doc)
  assert.equal(first.title, '대체 제목')
  assert.equal(first.content_hash, createHash('sha256').update('대체 제목\n대체 제목\n본문').digest('hex'))
  doc.querySelector('button').textContent = '새 조작'
  assert.equal((await collect(doc)).content_hash, first.content_hash)
  doc.querySelector('p').textContent = '새 본문'
  assert.notEqual((await collect(doc)).content_hash, first.content_hash)
})

test('밝은 대표색은 흰 글자 대비 4.5 이상으로 어둡게 만든다', async t => {
  const doc = await fixture(t, 'portal')
  const color = pickSiteColor(doc)
  assert.match(color, /^#[a-f0-9]{6}$/)
  assert.ok(contrastRatio(color, '#ffffff') >= 4.5)
  assert.equal(contrastRatio('#000000', '#ffffff'), 21)
  assert.equal(contrastRatio('#ffffff', '#ffffff'), 1)
  doc.querySelector('meta[name="theme-color"]').remove()
  doc.querySelector('header').style.backgroundColor = '#224488'
  assert.equal(pickSiteColor(doc), '#224488')
  doc.body.innerHTML = '<a href="/1" style="color:#145899">하나</a><a href="/2" style="color:#145899">둘</a>'
  assert.equal(pickSiteColor(doc), '#145899')
  doc.body.replaceChildren()
  assert.equal(pickSiteColor(doc), '#17337a')
})

test('1차 1: 광고 표시가 있는 큰 영역은 남기고 표시와 인접한 작은 광고만 뺀다', async t => {
  const doc = await fixture(t, 'ad-markers')
  doc.getElementById('long-story').textContent = '마을의 긴 소식을 차례로 전해 드립니다. '.repeat(25)
  assert.equal(isNoise(doc.getElementById('large-region')), false)
  assert.equal(isNoise(doc.getElementById('long-region')), false)
  assert.equal(isNoise(doc.getElementById('five-controls')), false)
  assert.equal(isNoise(doc.getElementById('small-slot')), true)
  const model = await collect(doc)
  assert.ok(model.blocks.some(block => block.text === '오늘의 소식'))
  assert.ok(model.blocks.some(block => block.text?.startsWith('마을의 긴 소식')))
  assert.equal(model.actions.length, 10)
  assert.ok(model.actions.some(action => action.label === '도서관 소식'))
  assert.doesNotMatch(JSON.stringify(model), /제외|"AD"|"광고"/)
})

test('1차 2: 본문 제한을 채운 뒤 등장하는 대화상자의 글과 버튼도 맨 앞에 둔다', async t => {
  const doc = await fixture(t, 'dialogs')
  doc.getElementById('many-items').insertAdjacentHTML('beforeend', [
    ...Array.from({ length: 210 }, (_, index) => `<p>본문 안내 ${index}</p>`),
    ...Array.from({ length: 240 }, (_, index) => `<button>본문 버튼 ${index}</button>`),
  ].join(''))
  const model = await collect(doc)
  const firstIds = ['dialog-close', 'dialog-link', 'alert-close', 'modal-close', 'fixed-close']
    .map(id => doc.getElementById(id).dataset.smId)
  assert.deepEqual(model.actions.slice(0, 5).map(action => action.id), firstIds)
  assert.deepEqual(model.actions.slice(5).map(action => action.label),
    Array.from({ length: 195 }, (_, index) => `본문 버튼 ${index}`))
  assert.equal(model.actions.length, 200)
  assert.deepEqual(model.actions.map(action => action.no),
    Array.from({ length: 200 }, (_, index) => index + 1))
  assert.equal(model.blocks.length, 200)
  assert.deepEqual(model.blocks.slice(0, 5).map(block => block.text), [
    '시스템 정기점검 안내',
    '오늘 저녁에는 점검으로 서비스를 잠시 쉽니다.',
    '임시 운영 시간을 확인해 주세요.',
    '방문 예약을 확인해 주세요.',
    '가운데에 크게 나타나는 방문 안내입니다.',
  ])
  assert.equal(model.blocks[5].text, '생활 안내')
  assert.doesNotMatch(JSON.stringify(model), /제외|상단 고정 메뉴|왼쪽 고정 메뉴/)
  assert.equal(model.nav.length, 0)
  assert.deepEqual(await collect(doc), model)
})

test('1차 3: 복제 슬라이드와 같은 이름·주소 링크를 빼되 다른 캐러셀과 주소는 유지한다', async t => {
  const doc = await fixture(t, 'carousels')
  // 중복 제거를 검사하는 이름은 5차의 도움말 도구 필터와 구분한다.
  doc.getElementById('different-name').textContent = '이사 안내'
  const model = await collect(doc)
  assert.doesNotMatch(JSON.stringify(model), /제외/)
  assert.equal(model.blocks.filter(block => block.text?.startsWith('전입과')).length, 1)
  assert.ok(model.blocks.some(block => block.text === '다른 넘겨 보기의 첫 안내입니다.'))
  for (const id of ['original-link', 'different-target', 'different-name']) {
    assert.ok(model.actions.some(action => action.id === doc.getElementById(id).dataset.smId))
  }
  assert.equal(doc.getElementById('repeated-link').hasAttribute('data-sm-id'), false)
  assert.ok(model.actions.some(action => action.label === '독립 안내'))
  assert.equal(model.actions.length, 5)
  assert.deepEqual(await collect(doc), model)

  // 다음 수집에서는 현재 보이는 첫 슬라이드를 새로 골라야 한다.
  doc.getElementById('original-slide').hidden = true
  const updated = await collect(doc)
  assert.ok(updated.actions.some(action => action.label === '제외복제버튼'))
  assert.equal(doc.getElementById('original-link').hasAttribute('data-sm-id'), false)
})

test('1차 4: 제목이 없거나 같아도 감싼 영역과 순번으로 버튼 이름을 구분한다', async t => {
  const doc = await fixture(t, 'repeated-labels')
  const model = await collect(doc)
  const labels = model.actions.map(action => action.label)
  assert.deepEqual(labels.slice(0, 7), [
    '지역 방송 · LIVE', '문화 방송 · LIVE',
    '주민 모임 · 더보기', '문화 행사 · 더보기',
    '같은 영역 · 진행', '같은 영역 · 진행 (2번째)', '같은 영역 · 진행 (3번째)',
  ])
  assert.ok(labels.every(label => !label.startsWith('이전페이지 보기')))
  assert.equal(new Set(labels).size, labels.length)
  assert.ok(labels.every(label => label.length <= 80))
  assert.doesNotMatch(JSON.stringify(model), /abc@example|010-1234/)
  assert.deepEqual(await collect(doc), model)
})

test('1차 5: 폼 밖·무명·3단계 검색 버튼을 연결하고 숨김·비활성·먼 버튼은 제외한다', async t => {
  const doc = await fixture(t, 'search-buttons')
  for (const el of doc.querySelectorAll('input')) {
    Object.defineProperty(el, 'value', {
      get() {
        assert.fail('검색 연결 중에도 입력값을 읽으면 안 됩니다')
      },
    })
  }
  const model = await collect(doc)
  const inputFor = id => model.inputs.find(input => input.id === doc.getElementById(id).dataset.smId)
  for (const id of ['outside', 'empty-submit', 'third-parent', 'associated']) {
    const buttonId = doc.getElementById(`${id}-button`).dataset.smId
    assert.ok(buttonId)
    assert.equal(inputFor(id).submit_id, buttonId)
    const action = model.actions.find(action => action.id === buttonId)
    assert.ok(action)
    assert.ok(action.label.startsWith('검색') || action.label === '자료 검색')
  }
  assert.equal(inputFor('too-far').submit_id, undefined)
  assert.equal(inputFor('blocked').submit_id, undefined)
  assert.equal(doc.getElementById('unnamed').hasAttribute('data-sm-id'), false)
  assert.doesNotMatch(JSON.stringify(model), /제외/)
  assert.deepEqual(await collect(doc), model)
})

test('1차 5: 이름을 보완한 검색 버튼도 200개 제한 안에 확보한다', async t => {
  const doc = await fixture(t, 'search-buttons')
  doc.querySelector('main').insertAdjacentHTML('afterbegin',
    Array.from({ length: 240 }, (_, index) => `<button>일반 버튼 ${index}</button>`).join(''))
  const model = await collect(doc)
  assert.equal(model.actions.length, 200)
  for (const id of ['outside', 'empty-submit', 'third-parent', 'associated']) {
    const input = model.inputs.find(item => item.id === doc.getElementById(id).dataset.smId)
    assert.ok(model.actions.some(action => action.id === input.submit_id))
  }
  assert.deepEqual(model.actions.map(action => action.no),
    Array.from({ length: 200 }, (_, index) => index + 1))
})

test('1차 6: 상단과 조작 요소의 저채도 색을 건너뛰고 유채색 또는 기본색을 고른다', async t => {
  const doc = await fixture(t, 'site-colors')
  assert.equal(pickSiteColor(doc), '#145899')
  doc.getElementById('brand-link').remove()
  assert.equal(pickSiteColor(doc), '#145899')
  doc.getElementById('brand-button').remove()
  assert.equal(pickSiteColor(doc), '#17337a')
  for (const color of ['#333333', '#ffffff', '#000000', '#1e2124']) {
    doc.querySelector('header').style.backgroundColor = color
    assert.equal(pickSiteColor(doc), '#17337a')
  }
  doc.querySelector('header').style.backgroundColor = '#224488'
  assert.equal(pickSiteColor(doc), '#224488')
  doc.head.insertAdjacentHTML('beforeend', '<meta name="theme-color" content="#333333">')
  assert.equal(pickSiteColor(doc), '#333333')
  assert.ok(contrastRatio(pickSiteColor(doc), '#ffffff') >= 4.5)
})

test('1차 7: 일반적인 제목에 사이트 이름·첫 본문 제목·로고 이름을 순서대로 보완한다', async t => {
  const doc = await fixture(t, 'generic-title')
  for (const title of ['메인', '홈', 'Home', 'INDEX', '안내']) {
    doc.title = title
    assert.equal((await collect(doc)).title, `가상 주민센터 ${title}`)
  }
  doc.title = '메인'
  doc.querySelector('meta[property="og:site_name"]').remove()
  assert.equal((await collect(doc)).title, '우리 동네 안내소 메인')
  doc.querySelector('main h1').remove()
  assert.equal((await collect(doc)).title, '가상 생활포털 메인')
  doc.title = '가상 생활포털의 자세한 이용 안내'
  assert.equal((await collect(doc)).title, '가상 생활포털의 자세한 이용 안내')
  doc.title = ''
  assert.equal((await collect(doc)).title, '가상 생활포털')
  doc.querySelector('img').setAttribute('alt', 'abc@example.com')
  assert.doesNotMatch((await collect(doc)).title, /abc@example/)
})

test('2차 1: 팝업, 첫 검색, 묶음 구역 순서로 배열 자체를 정렬하고 재수집한다', async t => {
  const doc = await loadFixture(t, 'easy-order')
  const { model, meta } = await collectPage({ doc })
  const expected = ['dialog-link', 'dialog-close', 'header-submit',
    'search-button', 'outer-first', 'outer-last', 'inner', 'last'].map(id => doc.getElementById(id).dataset.smId)
  assert.deepEqual(model.actions.map(action => action.id), expected)
  assert.deepEqual(model.actions.map(action => action.no), [1, 2, 3, 4, 5, 6, 7, 8])
  assert.deepEqual(validatePageModel(model), { ok: true, errors: [] })
  assert.equal(meta.searchInputId, doc.getElementById('header-search').dataset.smId)
  assert.deepEqual(await collectPage({ doc, now: () => new Date(model.captured_at) }), { model, meta })
})

test('5차 반영: 탐색 메뉴는 남기고 펼침·화면 도구는 숨긴다', async t => {
  const doc = await loadFixture(t, 'easy-order')
  const { model, meta } = await collectPage({ doc })
  assert.deepEqual(model.nav.map(item => item.label), [
    '연습장 처음', '머리말 링크', '머리말 도구',
    '전체 메뉴', '이동 메뉴', '이동 도구', '본문 바로가기', '주요 내용',
    '꼬리말 링크', '꼬리말 도구', '정보 링크', '정보 도구',
  ])
  assert.equal(meta.hidden.controls, 4)
  const navIds = new Set(model.nav.map(item => item.id))
  assert.ok(model.actions.every(action => !navIds.has(action.id)))
  assert.ok(model.actions.some(action => action.id === doc.getElementById('dialog-link').dataset.smId))
  const menu = doc.querySelector('main button[aria-expanded]')
  menu.outerHTML = '<input id="input-menu" type="button" aria-expanded="false" value="입력형 메뉴">'
  const updated = await collectPage({ doc })
  assert.equal(doc.getElementById('input-menu').hasAttribute('data-sm-id'), false)
  assert.equal(updated.meta.hidden.controls, 4)
})

test('2차 3: 여러 구역이 각각 9개를 넘더라도 수집 결과에는 모두 남긴다', async t => {
  const doc = await loadFixture(t, 'easy-groups')
  const { model, meta } = await collectPage({ doc })
  assert.deepEqual(meta.sections.slice(0, 2).map(section => section.actionIds.length), [11, 10])
  // 광고 하나와 5차에서 숨기는 도움말 하나를 제외한다.
  assert.equal(model.actions.length, doc.querySelectorAll('main button, main a, div[role="tab"]').length - 2)
  assert.equal(meta.hidden.controls, 1)
  assert.deepEqual(new Set(meta.sections.flatMap(section => section.actionIds)),
    new Set(model.actions.map(action => action.id)))
  assert.equal(meta.hidden.ads, 1)
})

test('2차 4: 가장 가까운 상자로 묶고 자기 제목, 접근성 이름, 종류로 이름을 정한다', async t => {
  const doc = await loadFixture(t, 'easy-groups')
  const { model, meta } = await collectPage({ doc })
  assert.deepEqual(meta.sections.map(section => section.title), [
    '방문 서비스', '상담 서비스', '분류', '기사', '바로 가기', '같은 이름',
    '상자 제목', '상자 이름', '직접 붙인 제목', '기사', '짧은 링크와 긴 링크가 반반', '긴 버튼',
  ])
  assert.equal(meta.sections[5].actionIds.length, 2)
  assert.doesNotMatch(JSON.stringify({ model, meta }), /오늘 날씨|자주 쓰는 서비스|가상 광고/)
})

test('2차 5: 긴 링크가 과반인 구역만 기사로 표시하고 긴 버튼과 반반인 구역은 제외한다', async t => {
  const doc = await loadFixture(t, 'easy-groups')
  const { meta } = await collectPage({ doc })
  assert.deepEqual(meta.sections.filter(section => section.kind === 'articles').map(section => section.actionIds.length), [7, 1])
  assert.ok(meta.sections.slice(-2).every(section => section.kind === 'buttons'))
  const storyLinks = doc.querySelectorAll('#stories a')
  storyLinks[0].textContent = '가'.repeat(19)
  storyLinks[1].textContent = '나'.repeat(19)
  storyLinks[2].textContent = '다'.repeat(19)
  let collected = await collectPage({ doc })
  assert.equal(collected.meta.sections[3].kind, 'buttons')
  storyLinks[2].textContent = '다'.repeat(20)
  collected = await collectPage({ doc })
  assert.equal(collected.meta.sections[3].kind, 'articles')
})

test('2차 6: 요약 후보는 본문 안의 30자 이상 문단이며 머리말·꼬리말을 제외한다', async t => {
  const doc = await loadFixture(t, 'easy-summary')
  const { model, meta } = await collectPage({ doc })
  const candidates = model.blocks.filter(block => meta.summary.blockIds.includes(block.id))
  assert.deepEqual(candidates.map(block => block.id), [
    doc.querySelector('main h1').dataset.smId, doc.getElementById('summary-body').dataset.smId,
  ])
  doc.getElementById('summary-body').remove()
  const empty = await collectPage({ doc })
  assert.ok(empty.meta.summary.blockIds.every(id => empty.model.blocks.find(block => block.id === id).type === 'heading'))
  const boundary = doc.getElementById('summary-boundary')
  boundary.textContent += '나'
  assert.equal(Array.from(boundary.textContent).length, 30)
  const exact = await collectPage({ doc })
  assert.ok(exact.meta.summary.blockIds.includes(boundary.dataset.smId))
})

test('2차 7: 팝업별 같은 이름과 닫기를 제거하고 꼬리 없이 원래 이름을 유지한다', async t => {
  const doc = await loadFixture(t, 'easy-dialogs')
  const { model, meta } = await collectPage({ doc })
  assert.deepEqual(model.actions.filter(action => meta.dialog.actionIds.includes(action.id)).map(action => action.label), [
    '다른 이용 방법', '이용 시간 확인', '닫기', '확인', '다른 이용 방법', '닫기',
  ])
  for (const id of ['duplicate', 'different-address', 'text-close', 'same-button-two', 'same-name-link']) {
    assert.equal(doc.getElementById(id).hasAttribute('data-sm-id'), false)
  }
  for (const id of ['alternate', 'different-name', 'second-link', 'second-close', 'body-link']) {
    assert.ok(model.actions.some(action => action.id === doc.getElementById(id).dataset.smId))
  }
  doc.getElementById('alternate').hidden = true
  const updated = await collectPage({ doc })
  assert.ok(updated.model.actions.some(action => action.id === doc.getElementById('duplicate').dataset.smId))
  assert.equal(doc.getElementById('alternate').hasAttribute('data-sm-id'), false)
  const close = doc.getElementById('icon-close')
  close.textContent = ''
  close.removeAttribute('aria-label')
  close.setAttribute('data-dismiss', 'modal')
  const unnamed = await collectPage({ doc })
  assert.equal(unnamed.model.actions.find(action => action.id === close.dataset.smId).label, '닫기')
  assert.equal(doc.getElementById('text-close').hasAttribute('data-sm-id'), false)
})

test('2차 8: 목록 항목의 아래 문단까지 보이는 글자를 한 줄로 이어 120자만 수집한다', async t => {
  const doc = await loadFixture(t, 'easy-dialogs')
  Object.defineProperty(doc.querySelector('input'), 'value', { get() { assert.fail('입력값 접근 금지') } })
  const { model } = await collectPage({ doc })
  const list = model.blocks.find(block => block.type === 'list')
  assert.deepEqual(list.items.slice(0, 2), [
    '작업 일정: 수요일 저녁부터 목요일 아침까지',
    '점검 사유: 안내 장비를 교체하고 안전 상태를 확인합니다.',
  ])
  assert.equal(Array.from(list.items[2]).length, 120)
  assert.ok(list.items.every(item => !/\n|\s{2}/.test(item)))
  assert.doesNotMatch(JSON.stringify(model), /숨은 글자|읽으면 안 되는 값|보조 장식/)
})

test('2차 9: 사이트 색 추출과 대비 보정을 유지하며 호스트와 제목에 따라 분기하지 않는다', async t => {
  const doc = await loadFixture(t, 'easy-colors')
  const first = await collectPage({ doc })
  assert.equal(first.meta.siteColor, pickSiteColor(doc))
  assert.notEqual(first.meta.siteColor, '#ebc934')
  assert.ok(contrastRatio(first.meta.siteColor, '#ffffff') >= 4.5)
  const otherDoc = await loadFixture(t, 'easy-colors', 'https://another.test/different')
  const other = await collectPage({ doc: otherDoc })
  assert.equal(other.meta.siteColor, first.meta.siteColor)
  assert.deepEqual(other.meta.sections, first.meta.sections)
  doc.defaultView.history.replaceState({}, '', '/another')
  doc.title = '이름을 바꾼 가상 사이트'
  assert.equal((await collectPage({ doc })).meta.siteColor, first.meta.siteColor)
  doc.querySelector('meta[name="theme-color"]').remove()
  assert.equal((await collectPage({ doc })).meta.siteColor, '#245688')
})

test('변경 감시는 디바운스하고 자체 화면·속성을 무시하며 종료 시 복구한다', async t => {
  const doc = createDocument(t, '<main><p>본문</p></main><div id="screenmate-root"></div>')
  const win = doc.defaultView
  const originalPushState = win.history.pushState
  let changes = 0
  const stop = observePage(doc, () => { changes += 1 }, { delay: 10 })
  t.after(stop)
  doc.querySelector('p').setAttribute('data-sm-id', 'b1')
  doc.getElementById('screenmate-root').append(doc.createElement('p'))
  await wait(40)
  assert.equal(changes, 0)
  doc.querySelector('p').firstChild.data = '바뀐 본문'
  doc.querySelector('main').append(doc.createElement('p'))
  win.history.pushState({}, '', '/next')
  win.dispatchEvent(new win.PopStateEvent('popstate'))
  win.dispatchEvent(new win.HashChangeEvent('hashchange'))
  await wait(40)
  assert.equal(changes, 1)
  win.history.pushState({}, '', '/another')
  await wait(40)
  assert.equal(changes, 2)
  win.dispatchEvent(new win.PopStateEvent('popstate'))
  await wait(40)
  assert.equal(changes, 3)
  win.dispatchEvent(new win.HashChangeEvent('hashchange'))
  await wait(40)
  assert.equal(changes, 4)
  doc.querySelector('main').append(doc.createElement('p'))
  await wait(0)
  stop()
  win.history.pushState({}, '', '/stopped')
  await wait(40)
  assert.equal(changes, 4)
  assert.equal(win.history.pushState, originalPushState)
})

test('여러 변경 감시 중 하나를 꺼도 나머지 감시와 뒤에 설치된 history 처리를 유지한다', async t => {
  const doc = createDocument(t, '<main>본문</main>')
  const win = doc.defaultView
  let changes = 0
  const firstStop = observePage(doc, () => {}, { delay: 5 })
  const secondStop = observePage(doc, () => { changes += 1 }, { delay: 5 })
  t.after(firstStop)
  t.after(secondStop)
  firstStop()
  win.history.pushState({}, '', '/still-observed')
  await wait(30)
  assert.equal(changes, 1)
  const later = function () {}
  win.history.pushState = later
  secondStop()
  assert.equal(win.history.pushState, later)
})
