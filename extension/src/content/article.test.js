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
