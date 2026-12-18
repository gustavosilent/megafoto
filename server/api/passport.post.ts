import { randomBytes } from 'node:crypto'
import { and, eq, isNull, or } from 'drizzle-orm'
import { z } from 'zod'
import { tags } from '../database/schema'
import { getDb } from '../utils/db'
import { digest } from '../utils/invitations'
import { localPassport } from '../utils/localStore'
import { listAllMatchConfigs } from '../utils/matchStore'
import { getOwnerToken } from '../utils/ownerAuth'
import { assertRateLimit } from '../utils/rateLimit'

const key = 'mf_passport'
const schema = z.discriminatedUnion('action', [
  z.object({ action: z.literal('login'), code: z.string().regex(/^[a-f0-9]{64}$/) }),
  z.object({ action: z.literal('recover') }),
  z.object({ action: z.literal('logout') }),
  z.object({ action: z.literal('link'), id: z.string().uuid() }),
  z.object({ action: z.literal('move'), id: z.string().uuid(), confirmed: z.literal(true) }),
  z.object({ action: z.literal('list') })
])

export default defineEventHandler(async event => {
  setHeader(event, 'Cache-Control', 'private, no-store')
  assertRateLimit(event, { bucket: 'passport', limit: 30, windowMs: 300000 })
  const body = await readValidatedBody(event, schema.parse)
  if (body.action === 'logout') {
    deleteCookie(event, key, { path: '/' })
  }
  const raw = body.action === 'logout' ? undefined : getCookie(event, key)
  const cookie = raw && /^[a-f0-9]{64}$/.test(raw) ? raw : undefined
  if (body.action === 'recover' && !cookie) throw createError({ statusCode: 403 })
  const signedIn = !!cookie || ['link', 'move', 'login'].includes(body.action)
  const owner = getOwnerToken(event)
  const code = body.action === 'login' ? body.code : cookie || randomBytes(32).toString('hex')
  const passport = digest(code)
  const db = getDb()
  const published = await listAllMatchConfigs({ publishedOnly: true })
  if (body.action === 'link' || body.action === 'move') {
    const move = body.action === 'move'
    if (move && !getHeader(event, 'content-type')?.startsWith('application/json')) throw createError({ statusCode: 415 })
    if (!owner) throw createError({ statusCode: 403 })
    const ok = db ? (await db.update(tags).set({ passport }).where(and(
      eq(tags.id, body.id), eq(tags.owner_token, owner),
      move ? undefined : or(isNull(tags.passport), eq(tags.passport, passport))
    )).returning({ id: tags.id })).length : localPassport().link(body.id, owner, passport, move)
    if (!ok || ok === 'conflict') {
      // Only a verified pin owner may learn that it is already linked.
      const owned = db ? (await db.select({ id: tags.id }).from(tags).where(and(
        eq(tags.id, body.id), eq(tags.owner_token, owner)
      ))).length : ok === 'conflict'
      throw createError({ statusCode: owned ? 409 : 403 })
    }
  }
  const rows = !signedIn ? [] : db
    ? await db.select({ id: tags.id, matchId: tags.match_id }).from(tags).where(eq(tags.passport, passport))
    : localPassport().cards(passport)
  if (!rows.length && (body.action === 'login' || body.action === 'recover')) throw createError({ statusCode: 403 })
  if (signedIn && (!cookie || body.action === 'login')) {
    setCookie(event, key, code, {
      httpOnly: true, secure: getRequestProtocol(event) === 'https', sameSite: 'strict', path: '/', maxAge: 31536000
    })
  }
  // The device owner can see their own pins, never another collection's other games.
  const owned = !owner ? [] : db
    ? await db.select({ id: tags.id, matchId: tags.match_id, passport: tags.passport })
      .from(tags).where(eq(tags.owner_token, owner))
    : localPassport().owned(owner)
  const linked = new Map(rows.map(t => [t.matchId, t.id]))
  const device = new Map(owned.map(t => [t.matchId, t]))
  const matches = published.sort((a, b) => Date.parse(b.matchDate || b.createdAt) - Date.parse(a.matchDate || a.createdAt))
  function stamp(m: typeof matches[number], id: string) {
    return { id, slug: m.slug, title: m.title, date: m.matchDate, venue: m.venue,
      home: m.homeTeam, away: m.awayTeam, homeScore: m.homeScore, awayScore: m.awayScore }
  }
  const cards = matches.filter(m => linked.has(m.id)).map(m => stamp(m, linked.get(m.id)!))
  const deviceCards = matches.flatMap(m => {
    const tag = device.get(m.id)
    return tag && !linked.has(m.id) ? [{ ...stamp(m, tag.id), linked: !!tag.passport }] : []
  })
  return { cards, deviceCards, signedIn, code: body.action === 'recover' ||
    (!cookie && (body.action === 'link' || body.action === 'move')) ? code : undefined }
})
