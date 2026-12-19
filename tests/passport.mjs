import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

function extractCookies(response, existing = '') {
  const jar = new Map()
  for (const part of existing.split(';')) {
    const trimmed = part.trim()
    if (!trimmed) continue
    const eq = trimmed.indexOf('=')
    if (eq > 0) jar.set(trimmed.slice(0, eq), trimmed.slice(eq + 1))
  }
  const setCookies = typeof response.headers.getSetCookie === 'function'
    ? response.headers.getSetCookie()
    : [response.headers.get('set-cookie')].filter(Boolean)
  for (const header of setCookies) {
    const pair = header.split(';')[0]
    const eq = pair.indexOf('=')
    if (eq <= 0) continue
    const name = pair.slice(0, eq).trim()
    const value = pair.slice(eq + 1).trim()
    if (!value || /max-age=0/i.test(header)) jar.delete(name)
    else jar.set(name, value)
  }
  return [...jar.entries()].map(([k, v]) => `${k}=${v}`).join('; ')
}

export async function passport(origin, data, match, tag, cwd) {
  const owner = crypto.randomUUID()
  const request = (body, cookie = '', customOwner = owner) => fetch(origin + '/api/passport', {
    method: 'POST', headers: { 'content-type': 'application/json', 'x-megafoto-owner': customOwner, cookie },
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
      cookie = extractCookies(response, cookie)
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

  // --- Extended Passaporte Tricolor account, auto-link, merge, magic link, rotation & deactivation flows ---
  const adminLogin = await fetch(origin + '/api/admin/login', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ password: 'fixture-only' })
  })
  assert.equal(adminLogin.status, 200)
  const adminCookie = extractCookies(adminLogin)

  const deviceA = crypto.randomUUID()
  const deviceB = crypto.randomUUID()
  const ipA = '198.51.100.10'
  const ipB = '198.51.100.20'

  const reqWithIp = (body, cookie, customOwner, ip) => fetch(origin + '/api/passport', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-megafoto-owner': customOwner, 'x-forwarded-for': ip, cookie },
    body: JSON.stringify(body)
  })

  // 1. Create account before tagging, set displayName, auto-link on tag creation
  const createRes = await reqWithIp({ action: 'create', displayName: 'Torcedor Raiz' }, '', deviceA, ipA)
  assert.equal(createRes.status, 200)
  let sessionCookie = extractCookies(createRes)
  const createdAccount = await createRes.json()
  assert.equal(createdAccount.signedIn, true)
  assert.equal(createdAccount.code.length, 64)
  const oldKey = createdAccount.code

  const prefRes = await fetch(origin + '/api/passport/account', {
    method: 'PATCH',
    headers: { 'content-type': 'application/json', cookie: sessionCookie, 'x-forwarded-for': ipA },
    body: JSON.stringify({ displayName: 'Gremista 1903', autoFillName: true })
  })
  assert.equal(prefRes.status, 200)
  assert.equal((await prefRes.json()).displayName, 'Gremista 1903')

  const autoTagRes = await fetch(origin + '/api/tags/create', {
    method: 'POST',
    headers: { 'content-type': 'application/json', cookie: sessionCookie, 'x-megafoto-owner': deviceA, 'x-forwarded-for': ipA },
    body: JSON.stringify({ ...data, matchId: match.id, name: 'Gremista 1903', comment: 'Noite épica' })
  })
  assert.equal(autoTagRes.status, 201)
  const autoTagPayload = await autoTagRes.json()
  assert.equal(autoTagPayload.passportLinked, true)
  const firstTagId = autoTagPayload.tag.id

  // Same passport cannot create a second tag in the same match from another device
  const dupRes = await fetch(origin + '/api/tags/create', {
    method: 'POST',
    headers: { 'content-type': 'application/json', cookie: sessionCookie, 'x-megafoto-owner': deviceB, 'x-forwarded-for': ipB },
    body: JSON.stringify({ ...data, matchId: match.id, name: 'Outro' })
  })
  assert.equal(dupRes.status, 409)

  // Cross-device edit works solely via Passaporte session cookie (deviceB ownerToken)
  const editRes = await fetch(origin + '/api/tags/' + firstTagId, {
    method: 'PATCH',
    headers: { 'content-type': 'application/json', cookie: sessionCookie, 'x-megafoto-owner': deviceB, 'x-forwarded-for': ipB },
    body: JSON.stringify({ name: 'Gremista 1903', sector: 'Central', comment: 'Editado em outro aparelho' })
  })
  assert.equal(editRes.status, 200)
  assert.equal((await editRes.json()).tag.comment, 'Editado em outro aparelho')

  // 2. Guest deviceB creates a tag on same match (conflict) and on another match (auto-merge)
  const guestConflictRes = await fetch(origin + '/api/tags/create', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-megafoto-owner': deviceB, 'x-forwarded-for': ipB },
    body: JSON.stringify({ ...data, matchId: match.id, name: 'Temp Conflito', comment: 'Novo' })
  })
  assert.equal(guestConflictRes.status, 201)
  const conflictTagId = (await guestConflictRes.json()).tag.id

  const guestSecondMatchRes = await fetch(origin + '/api/tags/create', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-megafoto-owner': deviceB, 'x-forwarded-for': ipB },
    body: JSON.stringify({ ...data, matchId: latest.id, name: 'Segundo Jogo', comment: 'Merge automático' })
  })
  assert.equal(guestSecondMatchRes.status, 201)
  const mergedTagId = (await guestSecondMatchRes.json()).tag.id

  // Log in on deviceB with oldKey -> merges latest.id and reports conflict on match.id
  const loginMergeRes = await reqWithIp({ action: 'login', code: oldKey }, '', deviceB, ipB)
  assert.equal(loginMergeRes.status, 200)
  sessionCookie = extractCookies(loginMergeRes)
  const loginMerge = await loginMergeRes.json()
  assert.equal(loginMerge.merged.tags, 1)
  assert.equal(loginMerge.conflicts.length, 1)
  assert.equal(loginMerge.conflicts[0].pendingTag.id, conflictTagId)
  assert.ok(loginMerge.cards.some(c => c.id === mergedTagId))

  // Resolve conflict keeping the new tag
  const resolveRes = await request({
    action: 'resolve_conflict',
    matchId: match.id,
    pendingTagId: conflictTagId,
    keep: 'pending'
  }, sessionCookie, deviceB)
  assert.equal(resolveRes.status, 200)
  const resolved = await resolveRes.json()
  assert.equal(resolved.conflicts.length, 0)
  assert.ok(resolved.cards.some(c => c.id === conflictTagId))
  assert.ok(!resolved.cards.some(c => c.id === firstTagId))

  // 2b. Verify legacy/unlinked challenge badge earned by the tag's owner_token is automatically backfilled into the passport
  const challenge = latest.sectors.flatMap(s => [...(s.challenges || []), ...(s.challenge ? [s.challenge] : [])])[0]
  if (challenge) {
    const hitRes = await fetch(origin + '/api/challenge', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-megafoto-owner': deviceB, 'x-forwarded-for': ipB },
      body: JSON.stringify({
        matchId: latest.id,
        challengeId: challenge.id,
        revision: challenge.revision,
        x: (challenge.left + challenge.right) / 2,
        y: (challenge.top + challenge.bottom) / 2
      })
    })
    assert.equal(hitRes.status, 200)
    assert.equal((await hitRes.json()).hit, true)
    // Open account from a completely different browser ownerToken carrying only the passport session cookie
    const acctRes = await fetch(origin + '/api/passport/account', {
      headers: { cookie: sessionCookie, 'x-megafoto-owner': crypto.randomUUID(), 'x-forwarded-for': '198.51.100.30' }
    })
    assert.equal(acctRes.status, 200)
    const acct = await acctRes.json()
    assert.ok(acct.stats.totalBadges >= 1, 'unlinked challenge badge must backfill into passport automatically')
    assert.ok(acct.badges.some(b => b.challengeId === challenge.id && b.matchId === latest.id))
  }

  // 3. Magic Link email verification & login via local dev outbox
  const email = 'passaporte-test@gremio.test'
  const emailRes = await fetch(origin + '/api/passport/email', {
    method: 'POST',
    headers: { 'content-type': 'application/json', cookie: sessionCookie },
    body: JSON.stringify({ email })
  })
  assert.equal(emailRes.status, 200)
  const outboxPath = resolve(cwd, '.data/dev-mail-outbox.json')
  const readLatestMagicToken = (purpose) => {
    const entries = JSON.parse(readFileSync(outboxPath, 'utf8'))
    const matchEntry = entries.find(e => e.to === email && e.purpose === purpose)
    assert.ok(matchEntry, `missing outbox entry for ${purpose}`)
    return new URL(matchEntry.url).searchParams.get('magic')
  }
  const verifyToken = readLatestMagicToken('verify_email')
  const verifyRes = await fetch(origin + '/api/passport/verify-magic', {
    method: 'POST',
    headers: { 'content-type': 'application/json', cookie: sessionCookie },
    body: JSON.stringify({ token: verifyToken })
  })
  assert.equal(verifyRes.status, 200)
  assert.equal((await verifyRes.json()).purpose, 'verify_email')
  // Replay must fail
  assert.equal((await fetch(origin + '/api/passport/verify-magic', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ token: verifyToken })
  })).status, 400)

  // Magic Link login & neutral response for unknown email
  const unknownMagic = await fetch(origin + '/api/passport/magic-link', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ email: 'nao-existe@gremio.test' })
  })
  assert.equal(unknownMagic.status, 200)
  const knownMagic = await fetch(origin + '/api/passport/magic-link', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ email })
  })
  assert.equal(knownMagic.status, 200)
  const loginToken = readLatestMagicToken('login')
  const magicLoginRes = await fetch(origin + '/api/passport/verify-magic', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ token: loginToken })
  })
  assert.equal(magicLoginRes.status, 200)
  sessionCookie = extractCookies(magicLoginRes)

  // Recover via Magic Link session without key cookie -> 409 KEY_UNAVAILABLE, then rotate key
  assert.equal((await request({ action: 'recover' }, sessionCookie, deviceB)).status, 409)
  const rotateRes = await fetch(origin + '/api/passport/rotate-key', {
    method: 'POST',
    headers: { cookie: sessionCookie }
  })
  assert.equal(rotateRes.status, 200)
  sessionCookie = extractCookies(rotateRes, sessionCookie)
  const newKey = (await rotateRes.json()).code
  assert.notEqual(newKey, oldKey)
  assert.equal((await request({ action: 'login', code: oldKey }, '', deviceB)).status, 403)
  assert.equal((await request({ action: 'login', code: newKey }, '', deviceB)).status, 200)

  // 4. Deactivate (keep pins, strip owner_token) -> blocks login -> visible in Admin -> reactivate restores login
  const deactRes = await fetch(origin + '/api/passport/deactivate', {
    method: 'POST',
    headers: { 'content-type': 'application/json', cookie: sessionCookie, 'x-megafoto-owner': deviceB },
    body: JSON.stringify({ confirmation: 'DESATIVAR', removePublicPins: false })
  })
  assert.equal(deactRes.status, 200)
  const blockedLogin = await request({ action: 'login', code: newKey }, '', deviceB)
  assert.equal(blockedLogin.status, 403)
  assert.equal((await blockedLogin.json()).data?.code, 'ACCOUNT_DEACTIVATED')
  // Device cookie can no longer edit the deactivated user's pin
  assert.equal((await fetch(origin + '/api/tags/' + conflictTagId, {
    method: 'PATCH',
    headers: { 'content-type': 'application/json', 'x-megafoto-owner': deviceB },
    body: JSON.stringify({ name: 'Hacker', sector: 'Central', comment: 'Não pode' })
  })).status, 403)

  // Admin overview lists the deactivated passport and can reactivate it
  const overviewRes = await fetch(origin + '/api/admin/overview', { headers: { cookie: adminCookie } })
  assert.equal(overviewRes.status, 200)
  const overview = await overviewRes.json()
  const listed = overview.passports.find(p => p.recoveryEmail === email)
  assert.ok(listed, 'deactivated passport must appear in admin overview')
  assert.equal(listed.status, 'deactivated')

  const reactRes = await fetch(origin + '/api/admin/passports/' + listed.id, {
    method: 'PATCH',
    headers: { 'content-type': 'application/json', cookie: adminCookie },
    body: JSON.stringify({ status: 'active' })
  })
  assert.equal(reactRes.status, 200)
  const relogin = await request({ action: 'login', code: newKey }, '', deviceB)
  assert.equal(relogin.status, 200)
  const reactivatedCookie = extractCookies(relogin)

  // Deactivate again with removePublicPins: true -> deletes pins cleanly
  const deactDeleteRes = await fetch(origin + '/api/passport/deactivate', {
    method: 'POST',
    headers: { 'content-type': 'application/json', cookie: reactivatedCookie, 'x-megafoto-owner': deviceB },
    body: JSON.stringify({ confirmation: 'DESATIVAR', removePublicPins: true })
  })
  assert.equal(deactDeleteRes.status, 200)
  const goneTag = await (await fetch(origin + '/api/tags/' + conflictTagId)).json()
  assert.equal(goneTag.tag, null)
}
