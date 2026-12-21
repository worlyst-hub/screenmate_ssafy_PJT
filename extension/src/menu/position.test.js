import test from 'node:test'
import assert from 'node:assert/strict'
import { clampCircle, placeDrawer } from './position.js'

const viewport = { width: 1000, height: 800 }
const place = (options = {}) => placeDrawer({
  x: 500, y: 200, size: 72, drawer: { width: 400, height: 300 }, viewport, ...options,
})

test('아래 공간이 충분하면 위쪽이 더 넓어도 아래로 펼친다', () => {
  assert.deepEqual(place({ y: 450, drawer: { width: 400, height: 200 } }), {
    left: 300, top: 498, maxHeight: 294, direction: 'down',
  })
})

test('아래 공간과 메뉴 높이가 같아도 아래로 펼친다', () => {
  assert.equal(place({ y: 450, drawer: { width: 400, height: 294 } }).direction, 'down')
})

test('화면 아래쪽에서는 원 위에 간격 12px를 두고 펼친다', () => {
  assert.deepEqual(place({ y: 700 }), {
    left: 300, top: 352, maxHeight: 644, direction: 'up',
  })
})

test('양쪽 모두 좁으면 더 넓은 쪽으로 펼치고 높이를 제한한다', () => {
  const drawer = { width: 400, height: 900 }
  assert.deepEqual(place({ y: 450, drawer }), {
    left: 300, top: 8, maxHeight: 394, direction: 'up',
  })
  assert.deepEqual(place({ y: 350, drawer }), {
    left: 300, top: 398, maxHeight: 394, direction: 'down',
  })
  assert.equal(place({ y: 400, drawer }).direction, 'down')
})

test('가로 가운데를 맞추고 양쪽 끝에는 12px 여백을 남긴다', () => {
  assert.equal(place().left, 300)
  assert.equal(place({ x: 44 }).left, 12)
  assert.equal(place({ x: 956 }).left, 588)
  assert.equal(place({ viewport: { width: 320, height: 800 }, x: 160 }).left, 12)
})

test('화면 밖 원 좌표를 가장자리 8px 안으로 제한한다', () => {
  assert.deepEqual(clampCircle({ x: -100, y: 1000, size: 72, viewport }), { x: 44, y: 756 })
  assert.deepEqual(clampCircle({ x: 1200, y: -100, size: 72, viewport }), { x: 956, y: 44 })
  assert.deepEqual(clampCircle({ x: 200, y: 300, size: 72, viewport }), { x: 200, y: 300 })
  assert.deepEqual(place({ x: -100, y: 1000 }), place({ x: 44, y: 756 }))
})

test('창이 줄면 원을 다시 안쪽으로 제한한다', () => {
  assert.deepEqual(clampCircle({ x: 956, y: 756, size: 72, viewport: { width: 320, height: 240 } }), {
    x: 276, y: 196,
  })
  assert.deepEqual(clampCircle({ x: 100, y: 100, size: 72, viewport: { width: 60, height: 80 } }), {
    x: 30, y: 40,
  })
})

test('결과가 늘거나 줄면 제한된 높이가 아닌 실제 높이로 방향을 다시 정한다', () => {
  assert.equal(place({ y: 450, drawer: { width: 400, height: 200 } }).direction, 'down')
  assert.equal(place({ y: 450, drawer: { width: 400, height: 600 } }).direction, 'up')
  assert.equal(place({ y: 450, drawer: { width: 400, height: 200 } }).direction, 'down')
})
