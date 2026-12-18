import { randomBytes } from 'node:crypto'
import { and, eq, gt } from 'drizzle-orm'
import { z } from 'zod'
import { invitations, tags } from '../database/schema'
import { getDb } from '../utils/db'
import { digest } from '../utils/invitations'
import { findLocalTagByMatchAndOwner, localInvitations } from '../utils/localStore'
import { getMatchById } from '../utils/matchStore'
import { getOrCreateOwnerToken } from '../utils/ownerAuth'
import { assertRateLimit } from '../utils/rateLimit'

const bodySchema = z.union([
  z.object({ action: z.literal('create'), matchId: z.string().uuid(),
    x: z.number().min(0).max(1), y: z.number().min(0) }),
  z.object({ action: z.enum(['resolve', 'decline', 'report', 'revoke']),
    token: z.string().regex(/^[a-f0-9]{64}$/) })
])

export default defineEventHandler(async event => {
  setHeader(event, 'Cache-Control', 'private, no-store')
  assertRateLimit(event, { bucket: 'invites', limit: 40, windowMs: 300000 })
  const body = await readValidatedBody(event, bodySchema.parse)
  const db = getDb()
  const now = Math.floor(Date.now() / 1000)
  const ownerToken = getOrCreateOwnerToken(event)
  const owner = digest(ownerToken)
  if (body.action === 'create') {
    assertRateLimit(event, { bucket: 'invite-create', limit: 10, windowMs: 300000 })
    const match = await getMatchById(body.matchId)
    if (!match?.isPublished || body.y > match.imageHeight / match.imageWidth) {
      throw createError({ statusCode: 400 })
    }
    const token = randomBytes(32).toString('hex')
    const row = { digest: digest(token), sender: owner, state: 'pending', tagId: null,
      matchId: match.id, x: body.x, y: body.y, expires: now + 7 * 86400 }
    if (db) await db.insert(invitations).values(row)
    else {
      const store = localInvitations()
      store.rows.push(row)
      store.save()
    }
    return { token }
  }

  const hash = digest(body.token)
  const pending = and(eq(invitations.digest, hash), eq(invitations.state, 'pending'), gt(invitations.expires, now))
  const row = db ? (await db.select().from(invitations).where(pending))[0]
    : localInvitations().rows.find(r => r.digest === hash)
  if (!row || row.expires <= now || !(await getMatchById(row.matchId))?.isPublished || row.state !== 'pending') {
    throw createError({ statusCode: 410 })
  }
  if (body.action === 'resolve') {
    if (row.sender === owner) return { reason: 'sender' }
    const existing = db
      ? (await db.select({ id: tags.id }).from(tags).where(and(
          eq(tags.match_id, row.matchId), eq(tags.owner_token, ownerToken)
        )).limit(1))[0]
      : findLocalTagByMatchAndOwner(row.matchId, ownerToken)
    if (existing) return { reason: 'existing' }
    return { matchId: row.matchId, x: row.x, y: row.y }
  }
  if (body.action === 'revoke' && row.sender !== owner) throw createError({ statusCode: 409 })
  const state = body.action === 'report' ? 'reported' : body.action === 'decline' ? 'declined' : 'revoked'
  if (db) {
    const changed = await db.update(invitations).set({ state }).where(pending).returning()
    if (!changed.length) throw createError({ statusCode: 409 })
  } else {
    row.state = state
    localInvitations().save()
  }
  return { ok: true }
})
