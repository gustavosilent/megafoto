import assert from 'node:assert/strict'

export async function stories(origin, data) {
  const post = (path, body, cookie = '') => fetch(origin + '/api/' + path, {
    method: 'POST', headers: { 'content-type': 'application/json', cookie }, body: JSON.stringify(body)
  })
  const login = await post('admin/login', { password: 'fixture-only' })
  const admin = login.headers.get('set-cookie').split(';')[0]
  const created = await post('tags/create', data)
  const owner = created.headers.get('set-cookie').split(';')[0]
  const { tag } = await created.json()
  const send = (action, cookie) => post('stories', { id: tag.id, action, category: 'Viagem' }, cookie)
  const list = async () => (await (await post('stories', { action: 'list', matchId: data.matchId })).json()).stories
  assert.equal((await send('approve', admin)).status, 409)
  assert.equal((await send('offer')).status, 403)
  assert.equal((await send('offer', owner)).status, 200)
  const readTag = async cookie => (await (await fetch(origin + '/api/tags/' + tag.id, { headers: { cookie } })).json()).tag
  assert.equal((await readTag(owner)).story, 'pending')
  assert.equal((await readTag('')).story, undefined)
  assert.equal((await list()).length, 0)
  assert.equal((await send('approve', admin)).status, 200)
  assert.equal((await list())[0].id, tag.id)
  assert.equal((await (await send('react', owner)).json()).saved, true)
  assert.equal((await (await send('react', owner)).json()).saved, false)
  const engagement = async cookie => (await fetch(origin + '/api/engagement?matchId=' + data.matchId, { headers: { cookie } })).json()
  assert.deepEqual((await engagement(owner)).hearts[tag.id], { count: 1, liked: true })
  assert.deepEqual((await engagement('')).hearts[tag.id], { count: 1, liked: false })
  assert.equal((await (await send('unreact', admin)).json()).saved, false)
  assert.equal((await (await send('unreact', owner)).json()).saved, true)
  assert.equal((await (await send('unreact', owner)).json()).saved, false)
  assert.deepEqual((await engagement(owner)).hearts[tag.id], { count: 0, liked: false })
  assert.equal((await (await send('react', owner)).json()).saved, true)
  const dismiss = cookie => fetch(origin + '/api/admin/tags/' + tag.id + '/report', {
    method: 'DELETE', headers: { cookie }
  })
  assert.equal((await post('tags/' + tag.id + '/report', {})).status, 200)
  assert.equal((await list()).length, 0)
  assert.equal((await engagement(owner)).hearts[tag.id], undefined)
  assert.ok([401,403].includes((await dismiss(owner)).status))
  assert.equal((await dismiss(admin)).status, 200)
  assert.equal((await list())[0].id, tag.id)
  assert.equal((await send('withdraw', owner)).status, 200)
  assert.equal((await list()).length, 0)
  assert.equal((await send('react', owner)).status, 409)
}
