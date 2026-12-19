import { and, eq, isNull, or } from 'drizzle-orm'
import { z } from 'zod'
import { tags } from '../database/schema'
import { getDb } from '../utils/db'
import { localPassport } from '../utils/localStore'
import { listAllMatchConfigs } from '../utils/matchStore'
import { getOwnerToken } from '../utils/ownerAuth'
import {
  clearPassportCookies,
  getPassportKeyCookie,
  getPassportSessionCookie,
  hasMatchingDownloadableKey,
  resolveActivePassport,
  setPassportKeyCookie,
  setPassportSessionCookie
} from '../utils/passportAuth'
import {
  createPassportAccount,
  createPassportSession,
  findOrMigratePassportByKey,
  getPassportAccountDetails,
  mergeOwnerSessionIntoPassport,
  resolveMergeConflict,
  revokePassportSession,
  type ActivePassport
} from '../utils/passportStore'
import { assertRateLimit } from '../utils/rateLimit'
import type { PassportMergeConflict, PassportMergeSummary } from '~/types/megafoto'

const schema = z.discriminatedUnion('action', [
  z.object({ action: z.literal('login'), code: z.string().regex(/^[a-f0-9]{64}$/) }),
  z.object({ action: z.literal('create'), displayName: z.string().max(80).optional() }),
  z.object({ action: z.literal('recover') }),
  z.object({ action: z.literal('logout') }),
  z.object({ action: z.literal('link'), id: z.string().uuid() }),
  z.object({ action: z.literal('move'), id: z.string().uuid(), confirmed: z.literal(true) }),
  z.object({
    action: z.literal('resolve_conflict'),
    matchId: z.string().uuid(),
    pendingTagId: z.string().uuid(),
    keep: z.enum(['existing', 'pending'])
  }),
  z.object({ action: z.literal('list') })
])

export default defineEventHandler(async event => {
  setHeader(event, 'Cache-Control', 'private, no-store')
  assertRateLimit(event, { bucket: 'passport', limit: 40, windowMs: 300000 })
  const body = await readValidatedBody(event, schema.parse)
  const owner = getOwnerToken(event)
  const db = getDb()

  if (body.action === 'logout') {
    await revokePassportSession(getPassportSessionCookie(event))
    clearPassportCookies(event)
  }

  let activePassport: ActivePassport | null = body.action === 'logout'
    ? null
    : await resolveActivePassport(event)
  let rawKeyForResponse: string | undefined
  let merged: PassportMergeSummary | undefined
  let conflicts: PassportMergeConflict[] = []

  if (body.action === 'recover') {
    if (!activePassport) throw createError({ statusCode: 403, message: 'Não conseguimos confirmar teu acesso.' })
    const keyCookie = getPassportKeyCookie(event)
    if (!keyCookie || !hasMatchingDownloadableKey(event, activePassport)) {
      throw createError({
        statusCode: 409,
        data: { code: 'KEY_UNAVAILABLE' },
        message: 'Como tu entrou por Magic Link (ou a chave foi trocada), gera uma nova chave em Minha conta.'
      })
    }
    rawKeyForResponse = keyCookie
  } else if (body.action === 'create') {
    if (!activePassport) {
      const created = await createPassportAccount({ displayName: body.displayName })
      activePassport = created.passport
      rawKeyForResponse = created.rawKey
      setPassportKeyCookie(event, created.rawKey)
      setPassportSessionCookie(event, created.sessionToken)
    }
    if (owner) {
      const mergeRes = await mergeOwnerSessionIntoPassport(owner, activePassport, { mergeTags: true })
      merged = mergeRes.merged
      conflicts = mergeRes.conflicts
    }
  } else if (body.action === 'login') {
    const found = await findOrMigratePassportByKey(body.code)
    if (!found) {
      throw createError({
        statusCode: 403,
        message: 'Chave inválida ou sem jogos. Confere o arquivo ou o código.'
      })
    }
    if (found.status === 'deactivated') {
      throw createError({
        statusCode: 403,
        data: { code: 'ACCOUNT_DEACTIVATED' },
        message: 'Esta conta foi desativada e não pode mais fazer login.'
      })
    }
    activePassport = found.passport
    const sessionToken = await createPassportSession(activePassport.id)
    setPassportKeyCookie(event, body.code)
    setPassportSessionCookie(event, sessionToken)
    if (owner) {
      const mergeRes = await mergeOwnerSessionIntoPassport(owner, activePassport, { mergeTags: true })
      merged = mergeRes.merged
      conflicts = mergeRes.conflicts
    }
  } else if (body.action === 'link' || body.action === 'move') {
    const move = body.action === 'move'
    if (move && !getHeader(event, 'content-type')?.startsWith('application/json')) {
      throw createError({ statusCode: 415 })
    }
    if (!owner) throw createError({ statusCode: 403 })

    // Verify ownership (and avoid creating an orphan passport on unauthorized/conflicting requests)
    const ownedRows = db
      ? await db.select({
        id: tags.id,
        matchId: tags.match_id,
        name: tags.name,
        passport: tags.passport,
        passportId: tags.passportId
      }).from(tags).where(and(eq(tags.id, body.id), eq(tags.owner_token, owner)))
      : (() => {
          const all = localPassport().owned(owner)
          return all.filter(t => t.id === body.id).map(t => ({
            id: t.id, matchId: t.matchId, name: '', passport: t.passport ?? null, passportId: t.passportId ?? null
          }))
        })()
    const targetTag = ownedRows[0]
    if (!targetTag) throw createError({ statusCode: 403 })

    if (!move && (
      (activePassport && targetTag.passportId && targetTag.passportId !== activePassport.id) ||
      (activePassport && targetTag.passport && targetTag.passport !== activePassport.keyDigest) ||
      (!activePassport && (targetTag.passportId || targetTag.passport))
    )) {
      throw createError({ statusCode: 409 })
    }

    let createdFresh = false
    if (!activePassport) {
      const created = await createPassportAccount({ displayName: targetTag.name })
      activePassport = created.passport
      rawKeyForResponse = created.rawKey
      setPassportKeyCookie(event, created.rawKey)
      setPassportSessionCookie(event, created.sessionToken)
      createdFresh = true
    }

    const passportDigest = activePassport.keyDigest
    const ok = db
      ? (await db.update(tags).set({
        passport: passportDigest,
        passportId: activePassport.id
      }).where(and(
        eq(tags.id, body.id),
        eq(tags.owner_token, owner),
        move ? undefined : or(
          and(isNull(tags.passport), isNull(tags.passportId)),
          eq(tags.passportId, activePassport.id),
          eq(tags.passport, passportDigest)
        )
      )).returning({ id: tags.id })).length
      : localPassport().link(body.id, owner, passportDigest, move, activePassport.id)

    if (!ok || ok === 'conflict') {
      throw createError({ statusCode: 409 })
    }

    // Merge session badges & likes when linking/moving (never force-merge other tags on explicit move)
    if (createdFresh || !move) {
      const mergeRes = await mergeOwnerSessionIntoPassport(owner, activePassport, { mergeTags: false })
      merged = {
        tags: 1,
        badges: mergeRes.merged.badges,
        likes: mergeRes.merged.likes
      }
      conflicts = mergeRes.conflicts
    }
  } else if (body.action === 'resolve_conflict') {
    if (!activePassport) throw createError({ statusCode: 401, message: 'Entra no teu Passaporte primeiro.' })
    await resolveMergeConflict(activePassport, owner, body.matchId, body.pendingTagId, body.keep)
  }

  const published = await listAllMatchConfigs({ publishedOnly: true })
  const matches = published.sort((a, b) => Date.parse(b.matchDate || b.createdAt) - Date.parse(a.matchDate || a.createdAt))

  const rows = !activePassport ? [] : db
    ? await db.select({ id: tags.id, matchId: tags.match_id }).from(tags)
      .where(or(eq(tags.passportId, activePassport.id), eq(tags.passport, activePassport.keyDigest)))
    : localPassport().cards(activePassport.keyDigest, activePassport.id)

  const owned = !owner ? [] : db
    ? await db.select({
      id: tags.id,
      matchId: tags.match_id,
      passport: tags.passport,
      passportId: tags.passportId
    }).from(tags).where(eq(tags.owner_token, owner))
    : localPassport().owned(owner)

  const linked = new Map(rows.map(t => [t.matchId, t.id]))
  const device = new Map(owned.map(t => [t.matchId, t]))

  function stamp(m: typeof matches[number], id: string) {
    return {
      id,
      slug: m.slug,
      title: m.title,
      date: m.matchDate,
      venue: m.venue,
      home: m.homeTeam,
      away: m.awayTeam,
      homeScore: m.homeScore,
      awayScore: m.awayScore
    }
  }

  const cards = matches.filter(m => linked.has(m.id)).map(m => stamp(m, linked.get(m.id)!))
  const deviceCards = matches.flatMap(m => {
    const tag = device.get(m.id)
    if (!tag || linked.get(m.id) === tag.id) return []
    // Hide unlinked device tag from deviceCards only when it's already in a conflict banner? Keep linked flag accurate for recovery.
    return [{ ...stamp(m, tag.id), linked: Boolean(tag.passport || tag.passportId) }]
  })

  let profile = undefined
  let stats = undefined
  if (activePassport) {
    const details = await getPassportAccountDetails(
      activePassport,
      owner,
      hasMatchingDownloadableKey(event, activePassport)
    )
    profile = details.account
    stats = details.stats
    conflicts = details.conflicts
  }

  return {
    cards,
    deviceCards,
    signedIn: Boolean(activePassport),
    code: rawKeyForResponse,
    profile,
    stats,
    merged,
    conflicts
  }
})
