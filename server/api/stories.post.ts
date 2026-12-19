import { and, eq, inArray, ne, or } from 'drizzle-orm'
import { z } from 'zod'
import { reactions, tags } from '../database/schema'
import { getDb } from '../utils/db'
import { requireAdmin } from '../utils/adminAuth'
import { getOwnerToken, getOrCreateOwnerToken } from '../utils/ownerAuth'
import { isTagOwnedByCaller, resolveActivePassport } from '../utils/passportAuth'
import { getMatchById } from '../utils/matchStore'
import { localStories, normalizeLocalReactions } from '../utils/localStore'
import { digest } from '../utils/invitations'
import { assertRateLimit } from '../utils/rateLimit'

const categories = ['Viagem', 'Família', 'Torcida'] as const
const schema = z.union([
  z.object({ action: z.literal('list'), matchId: z.string().uuid() }),
  z.object({ action: z.literal('approve'), id: z.string().uuid(), category: z.enum(categories) }),
  z.object({ action: z.enum(['offer', 'withdraw', 'reject', 'react', 'unreact']), id: z.string().uuid() })
])

export default defineEventHandler(async event => {
  setHeader(event, 'Cache-Control', 'private, no-store')
  assertRateLimit(event, { bucket: 'stories', limit: 40, windowMs: 300000 })
  const body = await readValidatedBody(event, schema.parse)
  const db = getDb()
  const conflict = createError({ statusCode: 409 })
  const approved = and(inArray(tags.story, [...categories]), eq(tags.reported, false))
  if (body.action === 'list') {
    if (!(await getMatchById(body.matchId))?.isPublished) throw createError({ statusCode: 404 })
    const stories = db
      ? await db.select({ id: tags.id, name: tags.name, comment: tags.comment, category: tags.story })
        .from(tags).where(and(eq(tags.match_id, body.matchId), approved)).limit(50)
      : localStories().rows.filter(t => t.match_id === body.matchId && !t.reported &&
        t.story && t.story !== 'pending').slice(0, 50)
        .map(t => ({ id: t.id, name: t.name, comment: t.comment, category: t.story }))
    return { stories }
  }
  if (body.action === 'approve' || body.action === 'reject') requireAdmin(event)
  const owner = getOwnerToken(event)
  const activePassport = await resolveActivePassport(event)
  const personal = body.action === 'offer' || body.action === 'withdraw'
  const forbidden = createError({ statusCode: 403 })
  if (personal && !owner && !activePassport) throw forbidden
  if (body.action === 'react' || body.action === 'unreact') {
    const remove = body.action === 'unreact'
    if (remove && !owner && !activePassport) return { saved: false }
    const actor = digest(body.id.toLowerCase() + (owner || getOrCreateOwnerToken(event)))
    if (db) {
      const [row] = await db.select({ match: tags.match_id }).from(tags).where(and(eq(tags.id, body.id), approved))
      if (!row || !(await getMatchById(row.match))?.isPublished) throw conflict
      if (remove) {
        const matchActor = activePassport
          ? or(eq(reactions.passportId, activePassport.id), eq(reactions.actor, actor))
          : eq(reactions.actor, actor)
        const result = await db.delete(reactions).where(and(eq(reactions.tagId, body.id), matchActor)).returning()
        return { saved: result.length > 0 }
      }
      if (activePassport) {
        const [already] = await db
          .select({ tagId: reactions.tagId })
          .from(reactions)
          .where(and(eq(reactions.tagId, body.id), or(eq(reactions.passportId, activePassport.id), eq(reactions.actor, actor))))
          .limit(1)
        if (already) return { saved: false }
      }
      const result = await db
        .insert(reactions)
        .values({ tagId: body.id, actor, passportId: activePassport?.id ?? null })
        .onConflictDoNothing()
        .returning()
      return { saved: result.length === 1 }
    }
    const store = localStories()
    const tag = store.rows.find(t => t.id === body.id)
    if (!tag || !(await getMatchById(tag.match_id))?.isPublished || !tag.story || tag.story === 'pending' || tag.reported) throw conflict
    const list = normalizeLocalReactions(tag.reactions)
    const isMatch = (r: { actor: string; passportId?: string | null }) =>
      r.actor === actor || Boolean(activePassport && r.passportId === activePassport.id)
    if (remove) {
      const next = list.filter(r => !isMatch(r))
      if (next.length === list.length) return { saved: false }
      tag.reactions = next
    } else {
      if (list.some(isMatch)) return { saved: false }
      list.push({ actor, passportId: activePassport?.id ?? null })
      tag.reactions = list
    }
    store.save()
    return { saved: true }
  }
  const story = body.action === 'approve' ? body.category : body.action === 'offer' ? 'pending' : null
  if (db) {
    const ownerCond = personal
      ? (activePassport
        ? or(
          eq(tags.passportId, activePassport.id),
          eq(tags.passport, activePassport.keyDigest),
          owner ? eq(tags.owner_token, owner) : undefined
        )
        : eq(tags.owner_token, owner!))
      : undefined
    if (personal) {
      const [existing] = await db.select().from(tags).where(eq(tags.id, body.id)).limit(1)
      if (!existing || !isTagOwnedByCaller(existing, owner, activePassport)) throw forbidden
    }
    const updated = await db.update(tags).set({ story }).where(and(
      eq(tags.id, body.id),
      ownerCond,
      story ? and(ne(tags.comment, ''), eq(tags.reported, false)) : undefined,
      body.action === 'approve' ? eq(tags.story, 'pending') : undefined
    )).returning({ id: tags.id })
    if (!updated.length) throw personal ? forbidden : conflict
  } else {
    const store = localStories()
    const row = store.rows.find(t => t.id === body.id)
    if (!row || (personal && !isTagOwnedByCaller(row, owner, activePassport))) throw forbidden
    if (story && (!row.comment || row.reported)) throw conflict
    if (body.action === 'approve' && row.story !== 'pending') throw conflict
    row.story = story
    store.save()
  }
  return { ok: true }
})
