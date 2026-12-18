import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createViewAnalytics } from '../shared/viewAnalytics.ts'

const match = crypto.randomUUID()
test('view, replay, adjustment, cancellation and confirmed record deduplication', () => {
  const events = []
  const a = createViewAnalytics(match, 'direct', 'desktop', event => events.push(event))
  for (let i = 0; i < 2; i++) {
    a.open()
    a.ready()
    a.interact()
    a.threshold()
  }
  a.start()
  a.position()
  a.position()
  a.cancel()
  a.cancel()
  a.position()
  a.submit('private-record')
  a.submit('private-record')
  a.cancel()
  assert.deepEqual(events.map(e => e.name), [
    'panorama_opened', 'panorama_ready', 'first_interaction', 'zoom_threshold_reached',
    'tag_started', 'tag_position_selected', 'tag_position_selected', 'tag_abandoned',
    'tag_started', 'tag_position_selected', 'tag_submitted'
  ])
  assert.equal(events[6].revision_count, 1)
  assert.equal(events[6].attempt_id, events[7].attempt_id)
  assert.notEqual(events[7].attempt_id, events[8].attempt_id)
  assert.equal(new Set(events.map(e => e.event_id)).size, events.length)
  assert.ok(!JSON.stringify(events).includes('private'))
  assert.ok(events.every(e => e.match_id === match && e.timestamp && e.schema_version === 1))
})
test('untrusted method, invalid match and unavailable consumer', () => {
  const events = []
  const a = createViewAnalytics(match, 'direct', 'mobile', event => events.push(event))
  a.sector('secret?token=123')
  a.sector('keyboard')
  assert.ok(!JSON.stringify(events).includes('secret'))
  assert.equal(events.at(-1).method, 'keyboard')
  createViewAnalytics('secret', 'direct', 'mobile', e => events.push(e)).open()
  assert.ok(!JSON.stringify(events).includes('secret'))
  const broken = createViewAnalytics(match, 'direct', 'desktop', () => { throw Error() })
  broken.position()
  broken.submit('record')
})

test('private identifiers and arbitrary channels never leave the adapter', () => {
  const events = []
  const a = createViewAnalytics(match, 'invitation', 'mobile', event => events.push(event))
  a.share('secret')
  a.souvenir('secret', 'secret')
  a.souvenir('story', 'secret')
  a.souvenir('story', 'secret')
  a.sharedOpen()
  a.sharedOpen()
  a.referral()
  a.referral()
  assert.deepEqual(events.map(e => e.name), ['souvenir_generated', 'shared_link_opened', 'referred_tag_created'])
  assert.ok(!JSON.stringify(events).includes('secret'))
})
