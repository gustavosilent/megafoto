import { test } from 'node:test'
import assert from 'node:assert/strict'
import { cluster, sectorAt } from '../shared/navigation.ts'

test('revision, seam, vertical bounds and ambiguous sector', () => {
  const region = { revision: 'v1', left: .95, right: .05, top: .1, bottom: .2 }
  const sector = { label: 'Norte', region }
  assert.equal(sectorAt([sector], .02, .15, 'v1'), 'Norte')
  assert.equal(sectorAt([sector], .99, .15, 'v1'), 'Norte')
  assert.equal(sectorAt([sector], .99, .22, 'v1'), '')
  assert.equal(sectorAt([sector], .99, .15, 'v2'), '')
  assert.equal(sectorAt([sector,sector], .99, .15, 'v1'), '')
})
test('cluster totals and expansion', () => {
  const markers = Array.from({ length: 2000 }, (_,i) => ({ xPx:i%300, yPx:i%100, tag:{id:i} }))
  const groups = cluster(markers, 2)
  assert.ok(groups.length < 50)
  assert.equal(groups.reduce((sum,g) => sum + g.count,0), 2000)
  assert.equal(cluster(markers, 8).length, 2000)
})

test('hunt ignores stale revisions and uses its own target', async () => {
  const { hitTarget } = await import('../shared/navigation.ts')
  const target = { revision: 'v1', left: .45, right: .55, top: .1, bottom: .2 }
  assert.equal(hitTarget(target, .5, .15, 'v1'), true)
  assert.equal(hitTarget(target, .1, .15, 'v1'), false)
  assert.equal(hitTarget(target, .5, .15, 'v2'), false)
})

test('ordered challenges retain legacy targets and exclude drafts, stale and duplicate IDs', async () => {
  const { playableChallenges } = await import('../shared/navigation.ts')
  const target = { revision: 'v1', id: 'legacy' }
  const sectors = [{ challenge: target }, { challenges: [
    { ...target, id: 'draft', published: false }, { ...target, revision: 'v0', id: 'old' },
    target, { ...target, id: 'two' }
  ] }]
  assert.deepEqual(playableChallenges(sectors, 'v1').map(t => t.id), ['legacy', 'two'])
})
