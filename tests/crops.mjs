import { test } from 'node:test'
import assert from 'node:assert/strict'
import { cropColumns } from '../shared/cropTiles.ts'

test('golden tile coordinates at both seams, truncated column and exact edges', () => {
  assert.deepEqual(cropColumns(-10, 20, 600, 256), [
    { x: 2, offset: -88, width: 88 }, { x: 0, offset: 0, width: 256 }
  ])
  assert.deepEqual(cropColumns(590, 20, 600, 256), [
    { x: 2, offset: 512, width: 88 }, { x: 0, offset: 600, width: 256 }
  ])
  assert.deepEqual(cropColumns(0, 256, 512, 256), [{ x: 0, offset: 0, width: 256 }])
})
