import { randomBytes, randomUUID } from 'node:crypto'
import { and, count, eq, gt, isNull, ne, or, sql } from 'drizzle-orm'
import { panoramaRevision, playableChallenges } from '~/shared/navigation'
import {
  challengeBadges,
  passportMagicLinks,
  passports,
  passportSessions,
  reactions,
  tags
} from '../database/schema'
import { getDb, isDatabaseConfigured } from './db'
import { digest } from './invitations'
import {
  localPassportStore,
  normalizeLocalReactions,
  type StoredLocalPassport
} from './localStore'
import { listAllMatchConfigs } from './matchStore'
import type {
  AdminPassportEntry,
  MatchConfig,
  PassportEarnedBadge,
  PassportMergeConflict,
  PassportMergeSummary,
  PassportProfile,
  PassportStampDetail,
  PassportStats,
  PassportStatus
} from '~/types/megafoto'

export interface ActivePassport {
  id: string
  keyDigest: string
  displayName: string
  autoFillName: boolean
  recoveryEmail: string | null
  emailVerifiedAt: string | null
  status: PassportStatus
  deactivatedAt: string | null
  createdAt: string
  lastSeenAt: string
}

const SESSION_TTL_MS = 365 * 24 * 60 * 60 * 1000
const MAGIC_LINK_TTL_MS = 15 * 60 * 1000
const LAST_SEEN_THROTTLE_MS = 5 * 60 * 1000

function toActivePassportFromDb(row: typeof passports.$inferSelect): ActivePassport {
  return {
    id: row.id,
    keyDigest: row.keyDigest,
    displayName: row.displayName,
    autoFillName: row.autoFillName,
    recoveryEmail: row.recoveryEmail,
    emailVerifiedAt: row.emailVerifiedAt ? row.emailVerifiedAt.toISOString() : null,
    status: row.status === 'deactivated' ? 'deactivated' : 'active',
    deactivatedAt: row.deactivatedAt ? row.deactivatedAt.toISOString() : null,
    createdAt: row.createdAt.toISOString(),
    lastSeenAt: row.lastSeenAt.toISOString()
  }
}

function toActivePassportFromLocal(row: StoredLocalPassport): ActivePassport {
  return { ...row }
}

function normalizeEmail(raw: string): string {
  return raw.trim().toLowerCase()
}

export function generatePassportSecret(): string {
  return randomBytes(32).toString('hex')
}

export async function createPassportAccount(opts?: {
  displayName?: string
  rawKey?: string
}): Promise<{ passport: ActivePassport; rawKey: string; sessionToken: string }> {
  const rawKey = opts?.rawKey && /^[a-f0-9]{64}$/.test(opts.rawKey) ? opts.rawKey : generatePassportSecret()
  const keyDigest = digest(rawKey)
  const displayName = (opts?.displayName || '').trim().slice(0, 80)
  const sessionToken = generatePassportSecret()
  const sessionDigest = digest(sessionToken)
  const now = new Date()
  const expiresAt = new Date(now.getTime() + SESSION_TTL_MS)

  const db = getDb()
  if (db) {
    const [inserted] = await db
      .insert(passports)
      .values({
        keyDigest,
        displayName,
        autoFillName: true,
        status: 'active',
        createdAt: now,
        lastSeenAt: now
      })
      .returning()
    if (!inserted) throw createError({ statusCode: 500, message: 'Não foi possível criar o passaporte.' })
    await db.insert(passportSessions).values({
      tokenDigest: sessionDigest,
      passportId: inserted.id,
      expiresAt,
      createdAt: now
    })
    return { passport: toActivePassportFromDb(inserted), rawKey, sessionToken }
  }

  if (isDatabaseConfigured()) throw createError({ statusCode: 503, statusMessage: 'Banco de dados indisponível.' })

  const store = localPassportStore()
  const record: StoredLocalPassport = {
    id: randomUUID(),
    keyDigest,
    displayName,
    autoFillName: true,
    recoveryEmail: null,
    emailVerifiedAt: null,
    status: 'active',
    deactivatedAt: null,
    createdAt: now.toISOString(),
    lastSeenAt: now.toISOString()
  }
  store.passports.push(record)
  store.sessions.push({
    tokenDigest: sessionDigest,
    passportId: record.id,
    expiresAt: expiresAt.toISOString(),
    createdAt: now.toISOString()
  })
  store.save()
  return { passport: toActivePassportFromLocal(record), rawKey, sessionToken }
}

export async function createPassportSession(passportId: string): Promise<string> {
  const sessionToken = generatePassportSecret()
  const tokenDigest = digest(sessionToken)
  const now = new Date()
  const expiresAt = new Date(now.getTime() + SESSION_TTL_MS)

  const db = getDb()
  if (db) {
    await db.insert(passportSessions).values({
      tokenDigest,
      passportId,
      expiresAt,
      createdAt: now
    })
    return sessionToken
  }
  if (isDatabaseConfigured()) throw createError({ statusCode: 503, statusMessage: 'Banco de dados indisponível.' })

  const store = localPassportStore()
  store.sessions.push({
    tokenDigest,
    passportId,
    expiresAt: expiresAt.toISOString(),
    createdAt: now.toISOString()
  })
  store.save()
  return sessionToken
}

export async function revokePassportSession(rawSessionToken: string | undefined): Promise<void> {
  if (!rawSessionToken || !/^[a-f0-9]{64}$/.test(rawSessionToken)) return
  const tokenDigest = digest(rawSessionToken)
  const db = getDb()
  if (db) {
    await db.delete(passportSessions).where(eq(passportSessions.tokenDigest, tokenDigest))
    return
  }
  if (isDatabaseConfigured()) return
  const store = localPassportStore()
  const idx = store.sessions.findIndex(s => s.tokenDigest === tokenDigest)
  if (idx >= 0) {
    store.sessions.splice(idx, 1)
    store.save()
  }
}

export async function findPassportBySession(
  rawSessionToken: string
): Promise<{ passport: ActivePassport; status: PassportStatus } | null> {
  if (!/^[a-f0-9]{64}$/.test(rawSessionToken)) return null
  const tokenDigest = digest(rawSessionToken)
  const now = Date.now()
  const db = getDb()
  if (db) {
    const [row] = await db
      .select({ passport: passports, expiresAt: passportSessions.expiresAt })
      .from(passportSessions)
      .innerJoin(passports, eq(passports.id, passportSessions.passportId))
      .where(eq(passportSessions.tokenDigest, tokenDigest))
      .limit(1)
    if (!row || row.expiresAt.getTime() <= now) return null
    const p = toActivePassportFromDb(row.passport)
    return { passport: p, status: p.status }
  }
  if (isDatabaseConfigured()) return null

  const store = localPassportStore()
  const sess = store.sessions.find(s => s.tokenDigest === tokenDigest)
  if (!sess || Date.parse(sess.expiresAt) <= now) return null
  const p = store.passports.find(item => item.id === sess.passportId)
  if (!p) return null
  return { passport: toActivePassportFromLocal(p), status: p.status }
}

export async function findOrMigratePassportByKey(
  rawKey: string
): Promise<{ passport: ActivePassport; status: PassportStatus } | null> {
  if (!/^[a-f0-9]{64}$/.test(rawKey)) return null
  const keyDigest = digest(rawKey)
  const db = getDb()
  if (db) {
    const [existing] = await db
      .select()
      .from(passports)
      .where(eq(passports.keyDigest, keyDigest))
      .limit(1)
    if (existing) {
      const p = toActivePassportFromDb(existing)
      return { passport: p, status: p.status }
    }
    // Lazy migration for legacy tags.passport_digest credentials
    const legacyTags = await db
      .select({ id: tags.id, name: tags.name, matchId: tags.match_id })
      .from(tags)
      .where(eq(tags.passport, keyDigest))
    if (!legacyTags.length) return null
    const now = new Date()
    const [created] = await db
      .insert(passports)
      .values({
        keyDigest,
        displayName: legacyTags[0]!.name || '',
        autoFillName: true,
        status: 'active',
        createdAt: now,
        lastSeenAt: now
      })
      .onConflictDoNothing()
      .returning()
    const target = created || (await db.select().from(passports).where(eq(passports.keyDigest, keyDigest)).limit(1))[0]
    if (!target) return null
    await db
      .update(tags)
      .set({ passportId: target.id })
      .where(and(eq(tags.passport, keyDigest), isNull(tags.passportId)))
    const p = toActivePassportFromDb(target)
    await syncPassportBadgesAndLikes(p, null)
    return { passport: p, status: p.status }
  }
  if (isDatabaseConfigured()) return null

  const store = localPassportStore()
  const existing = store.passports.find(p => p.keyDigest === keyDigest)
  if (existing) return { passport: toActivePassportFromLocal(existing), status: existing.status }

  const legacyTags = store.tags.filter(t => t.passport === keyDigest)
  if (!legacyTags.length) return null
  const nowIso = new Date().toISOString()
  const record: StoredLocalPassport = {
    id: randomUUID(),
    keyDigest,
    displayName: legacyTags[0]!.name || '',
    autoFillName: true,
    recoveryEmail: null,
    emailVerifiedAt: null,
    status: 'active',
    deactivatedAt: null,
    createdAt: nowIso,
    lastSeenAt: nowIso
  }
  store.passports.push(record)
  for (const t of legacyTags) {
    if (!t.passport_id) t.passport_id = record.id
  }
  store.save()
  const p = toActivePassportFromLocal(record)
  await syncPassportBadgesAndLikes(p, null)
  return { passport: p, status: record.status }
}

export async function touchPassportLastSeen(passport: ActivePassport): Promise<void> {
  if (Date.now() - Date.parse(passport.lastSeenAt) < LAST_SEEN_THROTTLE_MS) return
  const now = new Date()
  const db = getDb()
  if (db) {
    await db.update(passports).set({ lastSeenAt: now }).where(eq(passports.id, passport.id))
    return
  }
  if (isDatabaseConfigured()) return
  const store = localPassportStore()
  const p = store.passports.find(item => item.id === passport.id)
  if (p) {
    p.lastSeenAt = now.toISOString()
    store.save()
  }
}

export async function updatePassportDisplayName(
  passportId: string,
  displayName: string,
  autoFillName?: boolean
): Promise<ActivePassport> {
  const cleanName = displayName.trim().slice(0, 80)
  const db = getDb()
  if (db) {
    const patch: { displayName: string; autoFillName?: boolean } = { displayName: cleanName }
    if (autoFillName !== undefined) patch.autoFillName = autoFillName
    const [updated] = await db.update(passports).set(patch).where(eq(passports.id, passportId)).returning()
    if (!updated) throw createError({ statusCode: 404, message: 'Passaporte não encontrado.' })
    return toActivePassportFromDb(updated)
  }
  if (isDatabaseConfigured()) throw createError({ statusCode: 503, statusMessage: 'Banco de dados indisponível.' })

  const store = localPassportStore()
  const p = store.passports.find(item => item.id === passportId)
  if (!p) throw createError({ statusCode: 404, message: 'Passaporte não encontrado.' })
  p.displayName = cleanName
  if (autoFillName !== undefined) p.autoFillName = autoFillName
  store.save()
  return toActivePassportFromLocal(p)
}

export async function ensurePassportDisplayName(passport: ActivePassport, fallbackName: string): Promise<void> {
  if (passport.displayName.trim() || !fallbackName.trim()) return
  await updatePassportDisplayName(passport.id, fallbackName)
  passport.displayName = fallbackName.trim().slice(0, 80)
}

export async function findMergeConflicts(
  passport: ActivePassport,
  ownerToken: string | null,
  matches?: MatchConfig[]
): Promise<PassportMergeConflict[]> {
  if (!ownerToken) return []
  const allMatches = matches || await listAllMatchConfigs({ publishedOnly: true })
  const byId = new Map(allMatches.map(m => [m.id, m]))
  const db = getDb()
  if (db) {
    const [passportRows, ownerRows] = await Promise.all([
      db
        .select()
        .from(tags)
        .where(or(eq(tags.passportId, passport.id), eq(tags.passport, passport.keyDigest))),
      db
        .select()
        .from(tags)
        .where(and(eq(tags.owner_token, ownerToken), isNull(tags.passportId), isNull(tags.passport)))
    ])
    const existingByMatch = new Map(passportRows.map(r => [r.match_id, r]))
    const conflicts: PassportMergeConflict[] = []
    for (const pending of ownerRows) {
      const existing = existingByMatch.get(pending.match_id)
      const match = byId.get(pending.match_id)
      if (!existing || !match) continue
      conflicts.push({
        matchId: pending.match_id,
        matchTitle: match.title,
        matchSlug: match.slug,
        existingTag: {
          id: existing.id,
          name: existing.name,
          sector: existing.sector,
          comment: existing.comment,
          createdAt: existing.created_at.toISOString()
        },
        pendingTag: {
          id: pending.id,
          name: pending.name,
          sector: pending.sector,
          comment: pending.comment,
          createdAt: pending.created_at.toISOString()
        }
      })
    }
    return conflicts
  }
  if (isDatabaseConfigured()) return []

  const store = localPassportStore()
  const passportRows = store.tags.filter(t => t.passport_id === passport.id || t.passport === passport.keyDigest)
  const existingByMatch = new Map(passportRows.map(r => [r.match_id, r]))
  const conflicts: PassportMergeConflict[] = []
  for (const pending of store.tags) {
    if (pending.owner_token !== ownerToken || pending.passport_id || pending.passport) continue
    const existing = existingByMatch.get(pending.match_id)
    const match = byId.get(pending.match_id)
    if (!existing || !match) continue
    conflicts.push({
      matchId: pending.match_id,
      matchTitle: match.title,
      matchSlug: match.slug,
      existingTag: {
        id: existing.id,
        name: existing.name,
        sector: existing.sector,
        comment: existing.comment,
        createdAt: existing.created_at
      },
      pendingTag: {
        id: pending.id,
        name: pending.name,
        sector: pending.sector,
        comment: pending.comment,
        createdAt: pending.created_at
      }
    })
  }
  return conflicts
}

export async function syncPassportBadgesAndLikes(
  passport: ActivePassport,
  callerOwnerToken: string | null
): Promise<{ badges: number; likes: number }> {
  const result = { badges: 0, likes: 0 }
  const db = getDb()

  if (db) {
    const ownedTagRows = await db
      .select({ matchId: tags.match_id, ownerToken: tags.owner_token })
      .from(tags)
      .where(or(eq(tags.passportId, passport.id), eq(tags.passport, passport.keyDigest)))

    const badgePairMap = new Map<string, { matchId: string; owner: string }>()
    const ownerTokens = new Set<string>()

    for (const row of ownedTagRows) {
      if (!row.ownerToken) continue
      ownerTokens.add(row.ownerToken)
      const owner = digest(row.matchId + ':' + row.ownerToken)
      badgePairMap.set(`${row.matchId}|${owner}`, { matchId: row.matchId, owner })
    }

    if (callerOwnerToken) {
      ownerTokens.add(callerOwnerToken)
      const allMatches = await listAllMatchConfigs({ publishedOnly: false })
      for (const m of allMatches) {
        const owner = digest(m.id + ':' + callerOwnerToken)
        badgePairMap.set(`${m.id}|${owner}`, { matchId: m.id, owner })
      }
    }

    if (badgePairMap.size) {
      const existingBadges = await db
        .select({
          matchId: challengeBadges.matchId,
          revision: challengeBadges.revision,
          challengeId: challengeBadges.challengeId
        })
        .from(challengeBadges)
        .where(eq(challengeBadges.passportId, passport.id))
      const badgeKeys = new Set(existingBadges.map(b => `${b.matchId}|${b.revision}|${b.challengeId}`))

      for (const entry of badgePairMap.values()) {
        const rows = await db
          .select()
          .from(challengeBadges)
          .where(and(
            eq(challengeBadges.matchId, entry.matchId),
            eq(challengeBadges.owner, entry.owner),
            isNull(challengeBadges.passportId)
          ))
        for (const b of rows) {
          const k = `${b.matchId}|${b.revision}|${b.challengeId}`
          if (badgeKeys.has(k)) {
            await db.delete(challengeBadges).where(and(
              eq(challengeBadges.matchId, b.matchId),
              eq(challengeBadges.revision, b.revision),
              eq(challengeBadges.owner, b.owner),
              eq(challengeBadges.challengeId, b.challengeId)
            ))
          } else {
            await db
              .update(challengeBadges)
              .set({ passportId: passport.id })
              .where(and(
                eq(challengeBadges.matchId, b.matchId),
                eq(challengeBadges.revision, b.revision),
                eq(challengeBadges.owner, b.owner),
                eq(challengeBadges.challengeId, b.challengeId)
              ))
            badgeKeys.add(k)
            result.badges += 1
          }
        }
      }
    }

    if (ownerTokens.size) {
      const existingLikes = await db
        .select({ tagId: reactions.tagId })
        .from(reactions)
        .where(eq(reactions.passportId, passport.id))
      const likedSet = new Set(existingLikes.map(r => r.tagId))

      for (const token of ownerTokens) {
        const candidateReactions = await db
          .select({ tagId: reactions.tagId, actor: reactions.actor })
          .from(reactions)
          .where(and(
            isNull(reactions.passportId),
            sql`${reactions.actor} = encode(sha256(convert_to(${reactions.tagId}::text || ${token}, 'UTF8')), 'hex')`
          ))
        for (const r of candidateReactions) {
          if (likedSet.has(r.tagId)) {
            await db.delete(reactions).where(and(eq(reactions.tagId, r.tagId), eq(reactions.actor, r.actor)))
          } else {
            await db
              .update(reactions)
              .set({ passportId: passport.id })
              .where(and(eq(reactions.tagId, r.tagId), eq(reactions.actor, r.actor)))
            likedSet.add(r.tagId)
            result.likes += 1
          }
        }
      }
    }

    return result
  }

  if (isDatabaseConfigured()) return result

  const store = localPassportStore()
  const badgePairSet = new Set<string>()
  const ownerTokens = new Set<string>()

  for (const tag of store.tags) {
    if ((tag.passport_id === passport.id || tag.passport === passport.keyDigest) && tag.owner_token) {
      ownerTokens.add(tag.owner_token)
      badgePairSet.add(`${tag.match_id}|${digest(tag.match_id + ':' + tag.owner_token)}`)
    }
  }
  if (callerOwnerToken) {
    ownerTokens.add(callerOwnerToken)
    for (const m of store.matches) {
      badgePairSet.add(`${m.id}|${digest(m.id + ':' + callerOwnerToken)}`)
    }
  }

  let changed = false
  if (badgePairSet.size) {
    const badgeKeys = new Set(
      store.badges
        .filter(b => b.passportId === passport.id)
        .map(b => `${b.matchId}|${b.revision}|${b.challengeId}`)
    )
    for (let i = store.badges.length - 1; i >= 0; i--) {
      const b = store.badges[i]!
      if (b.passportId || !badgePairSet.has(`${b.matchId}|${b.owner}`)) continue
      const k = `${b.matchId}|${b.revision}|${b.challengeId}`
      if (badgeKeys.has(k)) {
        store.badges.splice(i, 1)
      } else {
        b.passportId = passport.id
        badgeKeys.add(k)
        result.badges += 1
      }
      changed = true
    }
  }

  if (ownerTokens.size) {
    for (const tag of store.tags) {
      if (!Array.isArray(tag.reactions) || !tag.reactions.length) continue
      const normalized = normalizeLocalReactions(tag.reactions)
      const targetActors = new Set([...ownerTokens].map(t => digest(tag.id + t)))
      let hasPassportLike = normalized.some(r => r.passportId === passport.id)
      let tagChanged = false
      const next = []
      for (const r of normalized) {
        if (!r.passportId && targetActors.has(r.actor)) {
          tagChanged = true
          if (!hasPassportLike) {
            next.push({ actor: r.actor, passportId: passport.id })
            hasPassportLike = true
            result.likes += 1
          }
        } else {
          next.push(r)
        }
      }
      if (tagChanged) {
        tag.reactions = next
        changed = true
      }
    }
  }

  if (changed) store.save()
  return result
}

export async function mergeOwnerSessionIntoPassport(
  ownerToken: string | null,
  passport: ActivePassport,
  opts?: { skipTagIds?: string[]; mergeTags?: boolean }
): Promise<{ merged: PassportMergeSummary; conflicts: PassportMergeConflict[] }> {
  const merged: PassportMergeSummary = { tags: 0, badges: 0, likes: 0 }
  const mergeTags = opts?.mergeTags !== false
  const skip = new Set(opts?.skipTagIds || [])
  const matches = await listAllMatchConfigs({ publishedOnly: true })
  const db = getDb()

  if (db) {
    if (ownerToken && mergeTags) {
      const [passportTags, ownerTags] = await Promise.all([
        db
          .select({ matchId: tags.match_id })
          .from(tags)
          .where(or(eq(tags.passportId, passport.id), eq(tags.passport, passport.keyDigest))),
        db
          .select({ id: tags.id, matchId: tags.match_id, name: tags.name, createdAt: tags.created_at })
          .from(tags)
          .where(and(eq(tags.owner_token, ownerToken), isNull(tags.passportId), isNull(tags.passport)))
      ])
      const existingMatches = new Set(passportTags.map(t => t.matchId))
      let newestMergedName = ''
      let newestMergedTime = 0
      for (const row of ownerTags) {
        if (skip.has(row.id) || existingMatches.has(row.matchId)) continue
        const updated = await db
          .update(tags)
          .set({ passportId: passport.id, passport: passport.keyDigest })
          .where(and(eq(tags.id, row.id), eq(tags.owner_token, ownerToken), isNull(tags.passportId), isNull(tags.passport)))
          .returning({ id: tags.id })
        if (updated.length) {
          existingMatches.add(row.matchId)
          merged.tags += 1
          const t = row.createdAt.getTime()
          if (t >= newestMergedTime) {
            newestMergedTime = t
            newestMergedName = row.name
          }
        }
      }
      if (!passport.displayName.trim() && newestMergedName) {
        await ensurePassportDisplayName(passport, newestMergedName)
      }
    }

    const synced = await syncPassportBadgesAndLikes(passport, ownerToken)
    merged.badges = synced.badges
    merged.likes = synced.likes

    const conflicts = await findMergeConflicts(passport, ownerToken, matches)
    return { merged, conflicts }
  }

  if (isDatabaseConfigured()) return { merged, conflicts: [] }

  const store = localPassportStore()
  let changed = false

  if (ownerToken && mergeTags) {
    const existingMatches = new Set(
      store.tags
        .filter(t => t.passport_id === passport.id || t.passport === passport.keyDigest)
        .map(t => t.match_id)
    )
    let newestMergedName = ''
    let newestMergedTime = 0
    for (const row of store.tags) {
      if (row.owner_token !== ownerToken || row.passport_id || row.passport) continue
      if (skip.has(row.id) || existingMatches.has(row.match_id)) continue
      row.passport_id = passport.id
      row.passport = passport.keyDigest
      existingMatches.add(row.match_id)
      merged.tags += 1
      changed = true
      const ts = Date.parse(row.created_at) || 0
      if (ts >= newestMergedTime) {
        newestMergedTime = ts
        newestMergedName = row.name
      }
    }
    if (!passport.displayName.trim() && newestMergedName) {
      const pRecord = store.passports.find(item => item.id === passport.id)
      if (pRecord) {
        pRecord.displayName = newestMergedName.trim().slice(0, 80)
        passport.displayName = pRecord.displayName
        changed = true
      }
    }
  }

  if (changed) store.save()
  const synced = await syncPassportBadgesAndLikes(passport, ownerToken)
  merged.badges = synced.badges
  merged.likes = synced.likes
  const conflicts = await findMergeConflicts(passport, ownerToken, matches)
  return { merged, conflicts }
}

export async function resolveMergeConflict(
  passport: ActivePassport,
  ownerToken: string | null,
  matchId: string,
  pendingTagId: string,
  keep: 'existing' | 'pending'
): Promise<void> {
  if (!ownerToken) throw createError({ statusCode: 403, message: 'Não conseguimos confirmar teu acesso neste navegador.' })
  const db = getDb()
  if (db) {
    const [pending] = await db
      .select()
      .from(tags)
      .where(and(
        eq(tags.id, pendingTagId),
        eq(tags.match_id, matchId),
        eq(tags.owner_token, ownerToken),
        isNull(tags.passportId),
        isNull(tags.passport)
      ))
      .limit(1)
    if (!pending) throw createError({ statusCode: 404, message: 'Conflito não encontrado.' })
    if (keep === 'existing') {
      await db.delete(tags).where(eq(tags.id, pendingTagId))
    } else {
      await db
        .delete(tags)
        .where(and(
          eq(tags.match_id, matchId),
          or(eq(tags.passportId, passport.id), eq(tags.passport, passport.keyDigest))
        ))
      await db
        .update(tags)
        .set({ passportId: passport.id, passport: passport.keyDigest })
        .where(eq(tags.id, pendingTagId))
    }
    return
  }
  if (isDatabaseConfigured()) throw createError({ statusCode: 503, statusMessage: 'Banco de dados indisponível.' })

  const store = localPassportStore()
  const pendingIdx = store.tags.findIndex(t =>
    t.id === pendingTagId &&
    t.match_id === matchId &&
    t.owner_token === ownerToken &&
    !t.passport_id &&
    !t.passport
  )
  if (pendingIdx === -1) throw createError({ statusCode: 404, message: 'Conflito não encontrado.' })
  if (keep === 'existing') {
    store.tags.splice(pendingIdx, 1)
  } else {
    const pendingTag = store.tags[pendingIdx]!
    for (let i = store.tags.length - 1; i >= 0; i--) {
      const t = store.tags[i]!
      if (t.id !== pendingTagId && t.match_id === matchId && (t.passport_id === passport.id || t.passport === passport.keyDigest)) {
        store.tags.splice(i, 1)
      }
    }
    pendingTag.passport_id = passport.id
    pendingTag.passport = passport.keyDigest
  }
  store.save()
}

export async function rotatePassportKey(passportId: string): Promise<string> {
  const newKey = generatePassportSecret()
  const newDigest = digest(newKey)
  const db = getDb()
  if (db) {
    const [updated] = await db
      .update(passports)
      .set({ keyDigest: newDigest })
      .where(eq(passports.id, passportId))
      .returning({ id: passports.id })
    if (!updated) throw createError({ statusCode: 404, message: 'Passaporte não encontrado.' })
    await db.update(tags).set({ passport: newDigest }).where(eq(tags.passportId, passportId))
    return newKey
  }
  if (isDatabaseConfigured()) throw createError({ statusCode: 503, statusMessage: 'Banco de dados indisponível.' })

  const store = localPassportStore()
  const p = store.passports.find(item => item.id === passportId)
  if (!p) throw createError({ statusCode: 404, message: 'Passaporte não encontrado.' })
  p.keyDigest = newDigest
  for (const t of store.tags) {
    if (t.passport_id === passportId) t.passport = newDigest
  }
  store.save()
  return newKey
}

export async function isEmailTakenByOtherActivePassport(email: string, excludePassportId?: string): Promise<boolean> {
  const normalized = normalizeEmail(email)
  const db = getDb()
  if (db) {
    const [row] = await db
      .select({ id: passports.id })
      .from(passports)
      .where(and(
        eq(passports.recoveryEmail, normalized),
        eq(passports.status, 'active'),
        excludePassportId ? ne(passports.id, excludePassportId) : undefined
      ))
      .limit(1)
    return Boolean(row)
  }
  if (isDatabaseConfigured()) return false
  const store = localPassportStore()
  return store.passports.some(p =>
    p.status === 'active' &&
    p.recoveryEmail === normalized &&
    (!excludePassportId || p.id !== excludePassportId)
  )
}

export async function findActivePassportByEmail(email: string): Promise<ActivePassport | null> {
  const normalized = normalizeEmail(email)
  const db = getDb()
  if (db) {
    const [row] = await db
      .select()
      .from(passports)
      .where(and(eq(passports.recoveryEmail, normalized), eq(passports.status, 'active')))
      .limit(1)
    return row ? toActivePassportFromDb(row) : null
  }
  if (isDatabaseConfigured()) return null
  const store = localPassportStore()
  const p = store.passports.find(item => item.status === 'active' && item.recoveryEmail === normalized)
  return p ? toActivePassportFromLocal(p) : null
}

export async function createPassportMagicLink(opts: {
  passportId: string
  purpose: 'login' | 'verify_email'
  targetEmail: string
}): Promise<string> {
  const token = generatePassportSecret()
  const tokenDigest = digest(token)
  const normalizedEmail = normalizeEmail(opts.targetEmail)
  const now = new Date()
  const expiresAt = new Date(now.getTime() + MAGIC_LINK_TTL_MS)

  const db = getDb()
  if (db) {
    // Invalidate older unused links for the same passport & purpose
    await db
      .update(passportMagicLinks)
      .set({ usedAt: now })
      .where(and(
        eq(passportMagicLinks.passportId, opts.passportId),
        eq(passportMagicLinks.purpose, opts.purpose),
        isNull(passportMagicLinks.usedAt)
      ))
    await db.insert(passportMagicLinks).values({
      tokenDigest,
      passportId: opts.passportId,
      purpose: opts.purpose,
      targetEmail: normalizedEmail,
      expiresAt,
      createdAt: now
    })
    return token
  }
  if (isDatabaseConfigured()) throw createError({ statusCode: 503, statusMessage: 'Banco de dados indisponível.' })

  const store = localPassportStore()
  for (const link of store.magicLinks) {
    if (link.passportId === opts.passportId && link.purpose === opts.purpose && !link.usedAt) {
      link.usedAt = now.toISOString()
    }
  }
  store.magicLinks.push({
    tokenDigest,
    passportId: opts.passportId,
    purpose: opts.purpose,
    targetEmail: normalizedEmail,
    expiresAt: expiresAt.toISOString(),
    usedAt: null,
    createdAt: now.toISOString()
  })
  store.save()
  return token
}

export async function invalidatePassportMagicLink(rawToken: string): Promise<void> {
  if (!/^[a-f0-9]{64}$/.test(rawToken)) return
  const tokenDigest = digest(rawToken)
  const now = new Date()
  const db = getDb()
  if (db) {
    await db
      .update(passportMagicLinks)
      .set({ usedAt: now })
      .where(and(eq(passportMagicLinks.tokenDigest, tokenDigest), isNull(passportMagicLinks.usedAt)))
    return
  }
  if (isDatabaseConfigured()) return
  const store = localPassportStore()
  const link = store.magicLinks.find(l => l.tokenDigest === tokenDigest && !l.usedAt)
  if (link) {
    link.usedAt = now.toISOString()
    store.save()
  }
}

export async function consumePassportMagicLink(rawToken: string): Promise<{
  passport: ActivePassport
  purpose: 'login' | 'verify_email'
  targetEmail: string
}> {
  if (!/^[a-f0-9]{64}$/.test(rawToken)) {
    throw createError({ statusCode: 400, message: 'Link inválido ou expirado.' })
  }
  const tokenDigest = digest(rawToken)
  const now = new Date()
  const db = getDb()

  if (db) {
    const [consumed] = await db
      .update(passportMagicLinks)
      .set({ usedAt: now })
      .where(and(
        eq(passportMagicLinks.tokenDigest, tokenDigest),
        isNull(passportMagicLinks.usedAt),
        gt(passportMagicLinks.expiresAt, now)
      ))
      .returning()
    if (!consumed) {
      throw createError({ statusCode: 400, message: 'Este link já foi usado ou expirou. Pede um novo.' })
    }
    const [pRow] = await db.select().from(passports).where(eq(passports.id, consumed.passportId)).limit(1)
    if (!pRow) throw createError({ statusCode: 400, message: 'Link inválido ou expirado.' })
    if (pRow.status === 'deactivated') {
      throw createError({
        statusCode: 403,
        data: { code: 'ACCOUNT_DEACTIVATED' },
        message: 'Esta conta foi desativada e não pode mais fazer login.'
      })
    }
    let finalRow = pRow
    if (consumed.purpose === 'verify_email') {
      const taken = await isEmailTakenByOtherActivePassport(consumed.targetEmail, pRow.id)
      if (taken) {
        throw createError({ statusCode: 409, message: 'Este e-mail já está vinculado a outro Passaporte ativo.' })
      }
      const [updated] = await db
        .update(passports)
        .set({ recoveryEmail: consumed.targetEmail, emailVerifiedAt: now })
        .where(eq(passports.id, pRow.id))
        .returning()
      if (updated) finalRow = updated
    }
    return {
      passport: toActivePassportFromDb(finalRow),
      purpose: consumed.purpose === 'verify_email' ? 'verify_email' : 'login',
      targetEmail: consumed.targetEmail
    }
  }

  if (isDatabaseConfigured()) throw createError({ statusCode: 503, statusMessage: 'Banco de dados indisponível.' })

  const store = localPassportStore()
  const link = store.magicLinks.find(l => l.tokenDigest === tokenDigest && !l.usedAt && Date.parse(l.expiresAt) > now.getTime())
  if (!link) {
    throw createError({ statusCode: 400, message: 'Este link já foi usado ou expirou. Pede um novo.' })
  }
  link.usedAt = now.toISOString()
  const p = store.passports.find(item => item.id === link.passportId)
  if (!p) {
    store.save()
    throw createError({ statusCode: 400, message: 'Link inválido ou expirado.' })
  }
  if (p.status === 'deactivated') {
    store.save()
    throw createError({
      statusCode: 403,
      data: { code: 'ACCOUNT_DEACTIVATED' },
      message: 'Esta conta foi desativada e não pode mais fazer login.'
    })
  }
  if (link.purpose === 'verify_email') {
    const taken = store.passports.some(item =>
      item.status === 'active' && item.id !== p.id && item.recoveryEmail === link.targetEmail
    )
    if (taken) {
      store.save()
      throw createError({ statusCode: 409, message: 'Este e-mail já está vinculado a outro Passaporte ativo.' })
    }
    p.recoveryEmail = link.targetEmail
    p.emailVerifiedAt = now.toISOString()
  }
  store.save()
  return {
    passport: toActivePassportFromLocal(p),
    purpose: link.purpose,
    targetEmail: link.targetEmail
  }
}

export async function getPendingVerificationEmail(passportId: string): Promise<string | null> {
  const now = new Date()
  const db = getDb()
  if (db) {
    const [row] = await db
      .select({ targetEmail: passportMagicLinks.targetEmail })
      .from(passportMagicLinks)
      .where(and(
        eq(passportMagicLinks.passportId, passportId),
        eq(passportMagicLinks.purpose, 'verify_email'),
        isNull(passportMagicLinks.usedAt),
        gt(passportMagicLinks.expiresAt, now)
      ))
      .limit(1)
    return row?.targetEmail || null
  }
  if (isDatabaseConfigured()) return null
  const store = localPassportStore()
  const found = store.magicLinks.find(l =>
    l.passportId === passportId &&
    l.purpose === 'verify_email' &&
    !l.usedAt &&
    Date.parse(l.expiresAt) > now.getTime()
  )
  return found?.targetEmail || null
}

function resolveChallengeTitles(match: MatchConfig): Map<string, string> {
  const rev = panoramaRevision(match)
  const list = playableChallenges(match.sectors, rev)
  const map = new Map<string, string>()
  for (const item of list) {
    map.set(item.id, item.title || item.clue.slice(0, 48) || 'Desafio Tricolor')
  }
  return map
}

export async function getPassportAccountDetails(
  passport: ActivePassport,
  ownerToken: string | null,
  hasDownloadableKey = false
): Promise<{
  account: PassportProfile
  stats: PassportStats
  stamps: PassportStampDetail[]
  badges: PassportEarnedBadge[]
  unlinkedDeviceCount: number
  conflicts: PassportMergeConflict[]
}> {
  const published = (await listAllMatchConfigs({ publishedOnly: true }))
    .sort((a, b) => Date.parse(b.matchDate || b.createdAt) - Date.parse(a.matchDate || a.createdAt))
  const byId = new Map(published.map(m => [m.id, m]))
  const challengeTitlesByMatch = new Map(published.map(m => [m.id, resolveChallengeTitles(m)]))

  const pendingEmail = await getPendingVerificationEmail(passport.id)
  await syncPassportBadgesAndLikes(passport, ownerToken)
  const conflicts = await findMergeConflicts(passport, ownerToken, published)

  let tagRows: Array<{
    id: string
    matchId: string
    name: string
    sector: string
    comment: string
    story: string | null
    likesCount: number
  }> = []
  let badgeRows: Array<{ matchId: string; revision: string; challengeId: string }> = []
  let likesGiven = 0
  let unlinkedDeviceCount = 0

  const db = getDb()
  if (db) {
    const [pTags, pBadges, givenRows, unlinkedRows] = await Promise.all([
      db
        .select({
          id: tags.id,
          matchId: tags.match_id,
          name: tags.name,
          sector: tags.sector,
          comment: tags.comment,
          story: tags.story,
          likesCount: count(reactions.tagId)
        })
        .from(tags)
        .leftJoin(reactions, eq(tags.id, reactions.tagId))
        .where(or(eq(tags.passportId, passport.id), eq(tags.passport, passport.keyDigest)))
        .groupBy(tags.id),
      db
        .select({
          matchId: challengeBadges.matchId,
          revision: challengeBadges.revision,
          challengeId: challengeBadges.challengeId
        })
        .from(challengeBadges)
        .where(eq(challengeBadges.passportId, passport.id)),
      db
        .select({ total: count() })
        .from(reactions)
        .where(eq(reactions.passportId, passport.id)),
      ownerToken
        ? db
          .select({ total: count() })
          .from(tags)
          .where(and(eq(tags.owner_token, ownerToken), isNull(tags.passportId), isNull(tags.passport)))
        : Promise.resolve([{ total: 0 }])
    ])
    tagRows = pTags.map(r => ({ ...r, likesCount: Number(r.likesCount) }))
    badgeRows = pBadges
    likesGiven = Number(givenRows[0]?.total ?? 0)
    unlinkedDeviceCount = Number(unlinkedRows[0]?.total ?? 0)
  } else if (!isDatabaseConfigured()) {
    const store = localPassportStore()
    tagRows = store.tags
      .filter(t => t.passport_id === passport.id || t.passport === passport.keyDigest)
      .map(t => ({
        id: t.id,
        matchId: t.match_id,
        name: t.name,
        sector: t.sector,
        comment: t.comment,
        story: t.story ?? null,
        likesCount: normalizeLocalReactions(t.reactions).length
      }))
    badgeRows = store.badges
      .filter(b => b.passportId === passport.id)
      .map(b => ({ matchId: b.matchId, revision: b.revision, challengeId: b.challengeId }))
    for (const t of store.tags) {
      likesGiven += normalizeLocalReactions(t.reactions).filter(r => r.passportId === passport.id).length
    }
    if (ownerToken) {
      unlinkedDeviceCount = store.tags.filter(t => t.owner_token === ownerToken && !t.passport_id && !t.passport).length
    }
  }

  // Deduplicate badges per (matchId, challengeId) matching current published matches
  const badgesByMatch = new Map<string, Array<{ id: string; title: string }>>()
  const earnedBadges: PassportEarnedBadge[] = []
  const seenBadgeKeys = new Set<string>()
  for (const b of badgeRows) {
    const match = byId.get(b.matchId)
    if (!match) continue
    const k = `${b.matchId}|${b.challengeId}`
    if (seenBadgeKeys.has(k)) continue
    seenBadgeKeys.add(k)
    const title = challengeTitlesByMatch.get(b.matchId)?.get(b.challengeId) || 'Desafio Tricolor'
    const list = badgesByMatch.get(b.matchId) ?? []
    list.push({ id: b.challengeId, title })
    badgesByMatch.set(b.matchId, list)
    earnedBadges.push({
      matchId: b.matchId,
      matchTitle: match.title,
      matchSlug: match.slug,
      matchDate: match.matchDate,
      challengeId: b.challengeId,
      title
    })
  }

  const stamps: PassportStampDetail[] = []
  const tagByMatch = new Map(tagRows.map(r => [r.matchId, r]))
  for (const m of published) {
    const r = tagByMatch.get(m.id)
    if (!r) continue
    stamps.push({
      id: r.id,
      matchId: m.id,
      title: m.title,
      slug: m.slug,
      date: m.matchDate,
      home: m.homeTeam,
      away: m.awayTeam,
      homeScore: m.homeScore,
      awayScore: m.awayScore,
      venue: m.venue,
      name: r.name,
      sector: r.sector,
      comment: r.comment,
      story: r.story,
      likesCount: r.likesCount,
      badges: badgesByMatch.get(m.id) || []
    })
  }

  const totalLikesReceived = tagRows.reduce((sum, r) => sum + r.likesCount, 0)
  const account: PassportProfile = {
    id: passport.id,
    displayName: passport.displayName,
    autoFillName: passport.autoFillName,
    recoveryEmail: passport.recoveryEmail,
    emailVerified: Boolean(passport.emailVerifiedAt),
    pendingEmail,
    status: passport.status,
    createdAt: passport.createdAt,
    hasDownloadableKey
  }
  const stats: PassportStats = {
    totalMatches: stamps.length,
    totalBadges: earnedBadges.length,
    totalLikesReceived,
    totalLikesGiven: likesGiven
  }
  return { account, stats, stamps, badges: earnedBadges, unlinkedDeviceCount, conflicts }
}

export async function deactivatePassportAccount(
  passport: ActivePassport,
  removePublicPins: boolean
): Promise<void> {
  const now = new Date()
  const db = getDb()
  if (db) {
    await db
      .update(passports)
      .set({ status: 'deactivated', deactivatedAt: now })
      .where(eq(passports.id, passport.id))
    await db.delete(passportSessions).where(eq(passportSessions.passportId, passport.id))
    await db
      .update(passportMagicLinks)
      .set({ usedAt: now })
      .where(and(eq(passportMagicLinks.passportId, passport.id), isNull(passportMagicLinks.usedAt)))
    if (removePublicPins) {
      await db
        .delete(tags)
        .where(or(eq(tags.passportId, passport.id), eq(tags.passport, passport.keyDigest)))
    } else {
      await db
        .update(tags)
        .set({ owner_token: null })
        .where(or(eq(tags.passportId, passport.id), eq(tags.passport, passport.keyDigest)))
    }
    return
  }
  if (isDatabaseConfigured()) throw createError({ statusCode: 503, statusMessage: 'Banco de dados indisponível.' })

  const store = localPassportStore()
  const p = store.passports.find(item => item.id === passport.id)
  if (!p) return
  p.status = 'deactivated'
  p.deactivatedAt = now.toISOString()
  for (let i = store.sessions.length - 1; i >= 0; i--) {
    if (store.sessions[i]!.passportId === passport.id) store.sessions.splice(i, 1)
  }
  for (const link of store.magicLinks) {
    if (link.passportId === passport.id && !link.usedAt) link.usedAt = now.toISOString()
  }
  if (removePublicPins) {
    for (let i = store.tags.length - 1; i >= 0; i--) {
      const t = store.tags[i]!
      if (t.passport_id === passport.id || t.passport === passport.keyDigest) {
        store.tags.splice(i, 1)
      }
    }
  } else {
    for (const t of store.tags) {
      if (t.passport_id === passport.id || t.passport === passport.keyDigest) {
        t.owner_token = null
      }
    }
  }
  store.save()
}

export async function listAdminPassports(): Promise<AdminPassportEntry[]> {
  const db = getDb()
  if (db) {
    const [pRows, tagCounts, badgeCounts, likeCounts] = await Promise.all([
      db.select().from(passports).orderBy(sql`${passports.status} DESC, ${passports.createdAt} DESC`),
      db
        .select({ passportId: tags.passportId, total: count() })
        .from(tags)
        .where(sql`${tags.passportId} IS NOT NULL`)
        .groupBy(tags.passportId),
      db
        .select({ passportId: challengeBadges.passportId, total: count() })
        .from(challengeBadges)
        .where(sql`${challengeBadges.passportId} IS NOT NULL`)
        .groupBy(challengeBadges.passportId),
      db
        .select({ passportId: tags.passportId, total: count(reactions.tagId) })
        .from(tags)
        .innerJoin(reactions, eq(tags.id, reactions.tagId))
        .where(sql`${tags.passportId} IS NOT NULL`)
        .groupBy(tags.passportId)
    ])
    const tagsMap = new Map(tagCounts.map(r => [r.passportId, Number(r.total)]))
    const badgesMap = new Map(badgeCounts.map(r => [r.passportId, Number(r.total)]))
    const likesMap = new Map(likeCounts.map(r => [r.passportId, Number(r.total)]))
    return pRows.map(p => ({
      id: p.id,
      shortId: p.id.slice(0, 8).toUpperCase(),
      displayName: p.displayName,
      recoveryEmail: p.recoveryEmail,
      emailVerified: Boolean(p.emailVerifiedAt),
      status: p.status === 'deactivated' ? 'deactivated' : 'active',
      matchesCount: tagsMap.get(p.id) ?? 0,
      badgesCount: badgesMap.get(p.id) ?? 0,
      likesReceived: likesMap.get(p.id) ?? 0,
      createdAt: p.createdAt.toISOString(),
      lastSeenAt: p.lastSeenAt.toISOString(),
      deactivatedAt: p.deactivatedAt ? p.deactivatedAt.toISOString() : null
    }))
  }
  if (isDatabaseConfigured()) return []

  const store = localPassportStore()
  return [...store.passports]
    .sort((a, b) => {
      if (a.status !== b.status) return a.status === 'deactivated' ? -1 : 1
      return b.createdAt.localeCompare(a.createdAt)
    })
    .map(p => {
      const ownTags = store.tags.filter(t => t.passport_id === p.id || t.passport === p.keyDigest)
      const badgesCount = store.badges.filter(b => b.passportId === p.id).length
      const likesReceived = ownTags.reduce((sum, t) => sum + normalizeLocalReactions(t.reactions).length, 0)
      return {
        id: p.id,
        shortId: p.id.slice(0, 8).toUpperCase(),
        displayName: p.displayName,
        recoveryEmail: p.recoveryEmail,
        emailVerified: Boolean(p.emailVerifiedAt),
        status: p.status,
        matchesCount: ownTags.length,
        badgesCount,
        likesReceived,
        createdAt: p.createdAt,
        lastSeenAt: p.lastSeenAt,
        deactivatedAt: p.deactivatedAt
      }
    })
}

export async function setAdminPassportStatus(
  passportId: string,
  status: PassportStatus
): Promise<AdminPassportEntry> {
  const now = new Date()
  const db = getDb()
  if (db) {
    const [existing] = await db.select().from(passports).where(eq(passports.id, passportId)).limit(1)
    if (!existing) throw createError({ statusCode: 404, message: 'Passaporte não encontrado.' })
    if (status === 'active' && existing.recoveryEmail) {
      const taken = await isEmailTakenByOtherActivePassport(existing.recoveryEmail, existing.id)
      if (taken) {
        throw createError({
          statusCode: 409,
          message: 'Outro Passaporte ativo já está usando este e-mail de recuperação.'
        })
      }
    }
    await db
      .update(passports)
      .set({
        status,
        deactivatedAt: status === 'deactivated' ? now : null
      })
      .where(eq(passports.id, passportId))
    if (status === 'deactivated') {
      await db.delete(passportSessions).where(eq(passportSessions.passportId, passportId))
      await db
        .update(passportMagicLinks)
        .set({ usedAt: now })
        .where(and(eq(passportMagicLinks.passportId, passportId), isNull(passportMagicLinks.usedAt)))
    }
    const all = await listAdminPassports()
    return all.find(p => p.id === passportId)!
  }
  if (isDatabaseConfigured()) throw createError({ statusCode: 503, statusMessage: 'Banco de dados indisponível.' })

  const store = localPassportStore()
  const p = store.passports.find(item => item.id === passportId)
  if (!p) throw createError({ statusCode: 404, message: 'Passaporte não encontrado.' })
  if (status === 'active' && p.recoveryEmail) {
    const taken = store.passports.some(item =>
      item.status === 'active' && item.id !== p.id && item.recoveryEmail === p.recoveryEmail
    )
    if (taken) {
      throw createError({
        statusCode: 409,
        message: 'Outro Passaporte ativo já está usando este e-mail de recuperação.'
      })
    }
  }
  p.status = status
  p.deactivatedAt = status === 'deactivated' ? now.toISOString() : null
  if (status === 'deactivated') {
    for (let i = store.sessions.length - 1; i >= 0; i--) {
      if (store.sessions[i]!.passportId === passportId) store.sessions.splice(i, 1)
    }
    for (const link of store.magicLinks) {
      if (link.passportId === passportId && !link.usedAt) link.usedAt = now.toISOString()
    }
  }
  store.save()
  const all = await listAdminPassports()
  return all.find(item => item.id === passportId)!
}
