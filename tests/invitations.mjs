import assert from 'node:assert/strict'

export async function invitations(origin, data) {
  const post = (body, owner, path = 'invitations') => fetch(origin + '/api/' + path, {
    method: 'POST', headers: { 'content-type': 'application/json', 'x-megafoto-owner': owner },
    body: JSON.stringify(body)
  })
  const sender = crypto.randomUUID()
  const create = async () => {
    const response = await post({ action: 'create', matchId: data.matchId, x: data.x, y: data.y }, sender)
    assert.equal(response.status, 200)
    return (await response.json()).token
  }
  const token = await create()
  const check = () => post({ action: 'resolve', token }, crypto.randomUUID())
  assert.deepEqual(await (await post({ action: 'resolve', token }, sender)).json(), { reason: 'sender' })
  const opened = await (await check()).json()
  assert.deepEqual(Object.keys(opened).sort(), ['matchId', 'x', 'y'])
  assert.deepEqual(await (await check()).json(), opened)
  const owners = [crypto.randomUUID(), crypto.randomUUID()]
  const claim = owner => post({ ...data, invitation: token }, owner, 'tags/create')
  assert.equal((await claim(sender)).status, 409)
  const results = await Promise.all(owners.map(claim))
  assert.deepEqual(results.map(r => r.status).sort(), [201, 409])
  const winner = results.findIndex(r => r.status === 201)
  const tag = (await results[winner].json()).tag
  assert.equal((await (await claim(owners[winner])).json()).tag.id, tag.id)
  assert.equal((await check()).status, 410)
  const other = await create()
  assert.deepEqual(await (await post({ action: 'resolve', token: other }, owners[winner])).json(), { reason: 'existing' })
  assert.equal((await post({ action: 'decline', token: other }, owners[1])).status, 200)
  assert.equal((await post({ action: 'resolve', token: other }, sender)).status, 410)
  assert.equal((await post({ action: 'revoke', token: await create() }, owners[1])).status, 409)
}

export async function invitationJourney(page) {
  await page.getByText('Encontrar um amigo', { exact: true }).first().click()
  await page.mouse.click(720, 440)
  await page.getByText('Criar convite').click()
  const url = await page.getByLabel('Link do convite').inputValue()
  assert.match(url, /invite=1#[a-f0-9]{64}$/)
  await page.goto(url)
  await page.getByText('Tu criou este convite.').waitFor()
  assert.equal(await page.getByText('Sou eu!', { exact: true }).count(), 0)
  await page.context().clearCookies()
  await page.goto('about:blank')
  await page.goto(url)
  await page.getByText('Sou eu!', { exact: true }).click()
  const form = page.locator('form[data-megafoto-overlay]')
  await form.locator('input').fill('Convidado')
  await form.locator('select').selectOption({ index: 1 })
  await form.locator('[type=submit]').click()
  await page.getByLabel('Fechar marcação').waitFor()
  assert.equal(await page.getByRole('button', { name: 'Publicar meu recado' }).count(), 0)
  await page.getByText('Encontrar um amigo', { exact: true }).last().click()
  await page.getByText('CANCELAR', { exact: true }).click()
}
