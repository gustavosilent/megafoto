import assert from 'node:assert/strict'

export async function passport(origin, data, match, tag) {
  const owner = crypto.randomUUID()
  const request = (body, cookie = '') => fetch(origin + '/api/passport', {
    method: 'POST', headers: { 'content-type': 'application/json', 'x-megafoto-owner': owner, cookie },
    body: JSON.stringify(body)
  })
  assert.equal((await request({ action: 'link', id: tag.id })).status, 403)
  assert.equal((await request({ action: 'move', id: tag.id, confirmed: true })).status, 403)
  const { match: latest } = await (await fetch(origin + '/api/matches/latest')).json()
  assert.notEqual(latest.id, match.id)
  let cookie = ''
  let code = ''
  let id
  for (const matchId of [match.id, latest.id]) {
    const created = await fetch(origin + '/api/tags/create', { method: 'POST',
      headers: { 'content-type': 'application/json', 'x-megafoto-owner': owner },
      body: JSON.stringify({ ...data, matchId }) })
    id = (await created.json()).tag.id
    const response = await request({ action: 'link', id }, cookie)
    assert.equal(response.status, 200)
    if (!cookie) {
      cookie = response.headers.get('set-cookie').split(';')[0]
      code = (await response.json()).code
    }
    await request({ action: 'link', id }, cookie)
  }
  assert.equal((await (await request({ action: 'list' }, cookie)).json()).cards.length, 2)
  assert.equal((await (await request({ action: 'list' })).json()).cards.length, 0)
  const device = await (await request({ action: 'list' })).json()
  assert.equal(device.deviceCards.length, 2)
  assert.ok(device.deviceCards.every(card => card.linked && card.slug && card.id))
  assert.equal((await request({ action: 'recover' })).status, 403)
  assert.equal((await request({ action: 'link', id })).status, 409)
  assert.equal((await (await request({ action: 'list' }, cookie)).json()).code, undefined)
  assert.equal((await (await request({ action: 'recover' }, cookie)).json()).code, code)
  assert.equal((await request({ action: 'logout' }, cookie)).status, 200)
  assert.equal((await request({ action: 'login', code })).status, 200)
  assert.equal((await request({ action: 'move', id })).status, 400)
  const moved = await (await request({ action: 'move', id, confirmed: true })).json()
  assert.deepEqual(moved.cards.map(c => c.id), [id])
  assert.equal((await (await request({ action: 'list' }, cookie)).json()).cards.length, 1)
  await fetch(origin + '/api/tags/' + id, { method: 'DELETE', headers: { 'x-megafoto-owner': owner } })
  assert.equal((await (await request({ action: 'list' }, cookie)).json()).cards.length, 1)
}
