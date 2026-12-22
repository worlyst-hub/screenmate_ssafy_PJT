import test from 'node:test'
import assert from 'node:assert/strict'
import { glossary } from './glossary.js'

test('조사를 인식하고 반복 용어는 한 번만 표시한다', () => {
  assert.deepEqual(glossary('가드닝을 배워요. 가드닝과 가드너는 달라요.').map(x => x.alternative),
    ['생활 원예', '정원사, 원예사'])
  assert.deepEqual(glossary('가드닝센터'), [])
})
