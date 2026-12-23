import test from 'node:test'
import assert from 'node:assert/strict'
import { JSDOM } from 'jsdom'
import { isArticlePage } from './article.js'

const page = (head, url = 'https://example.com/v/1') => new JSDOM(`<head>${head}</head>`, { url }).window.document
const data = value => `<script type="application/ld+json">${typeof value === 'string' ? value : JSON.stringify(value)}</script>`

test('기사 한 편을 보는 페이지만 기사로 판단한다', () => {
  assert.equal(isArticlePage(page('<meta property="og:type" content="article">')), true)
  assert.equal(isArticlePage(page(data({ '@type': 'NewsArticle' }))), true)
  assert.equal(isArticlePage(page(data({ '@graph': [{ '@type': 'WebSite' }, { '@type': ['Article'] }] }))), true)
})

test('첫 화면·목록·검색 페이지는 기사로 보지 않는다', () => {
  assert.equal(isArticlePage(page('')), false)
  assert.equal(isArticlePage(page('<meta property="og:type" content="website">')), false)
  assert.equal(isArticlePage(page('<meta property="og:type" content="article">', 'https://example.com/')), false)
  assert.equal(isArticlePage(page(data({ '@type': 'ItemList' }) + data('{잘못된 자료'))), false)
})

const size = (doc, selector, width, height) => {
  for (const el of doc.querySelectorAll(selector)) el.getBoundingClientRect = () => ({ width, height, top: 0, left: 0, right: width, bottom: height })
  return doc
}
const bodyPage = (body, url, head = '') => new JSDOM(`<head>${head}</head><body>${body}</body>`, { url }).window.document

test('T-44 6: 영상 한 편·사진 기사·안쪽 틀 글은 원본으로 둔다', () => {
  assert.equal(isArticlePage(page('<meta property="og:type" content="video.other">')), true)
  assert.equal(isArticlePage(size(bodyPage('<video></video>', 'https://example.com/play/1'), 'video', 500, 700)), true)
  assert.equal(isArticlePage(page('<meta property="og:title" content="사진">', 'https://example.com/p/viewer/12/ab')), true)
  assert.equal(isArticlePage(size(bodyPage('<iframe src="https://example.com/read"></iframe>', 'https://example.com/club/1'), 'iframe', 1024, 768)), true)
})

test('T-44 6: 목록·홈·작은 영상·글이 있는 바깥 문서는 쉬운 화면으로 둔다', () => {
  assert.equal(isArticlePage(size(bodyPage('<video></video><video></video>', 'https://example.com/sports'), 'video', 300, 170)), false)
  assert.equal(isArticlePage(bodyPage('', 'https://example.com/video')), false)
  assert.equal(isArticlePage(bodyPage('', 'https://example.com/gallery')), false)
  assert.equal(isArticlePage(size(bodyPage(`<iframe src="https://example.com/a"></iframe>${'본문 글자'.repeat(100)}`, 'https://example.com/b'), 'iframe', 1024, 768)), false)
})
