import { and, desc, eq, gte, lte, type SQL } from 'drizzle-orm'
import { tags } from '../../database/schema'
import { getDb, isDatabaseConfigured } from '../../utils/db'
import { queryLocalTags } from '../../utils/localStore'
import {
  getLatestPublishedMatch,
  getMatchById,
  getMatchBySlug,
  getPlatformStats
} from '../../utils/matchStore'
import { isValidUuid } from '../../utils/moderation'
import { getOwnerToken } from '../../utils/ownerAuth'
import { isTagOwnedByCaller, resolveActivePassport } from '../../utils/passportAuth'
import type { FanTag, TagsApiResponse } from '~/types/megafoto'

function parseOptionalNumber(raw: unknown): number | undefined {
  if (raw === undefined || raw === null || raw === '') return undefined
  const num = Number(raw)
  return Number.isFinite(num) ? num : undefined
}

export default defineEventHandler(async (event): Promise<TagsApiResponse> => {
  setHeader(event, 'Cache-Control', 'private, no-store')
  const query = getQuery(event)
  const callerToken = getOwnerToken(event)
  const activePassport = await resolveActivePassport(event)

  const matchIdParam = typeof query.matchId === 'string' ? query.matchId.trim() : ''
  const slugParam = typeof query.slug === 'string' ? query.slug.trim() : ''

  let match = null
  if (matchIdParam) {
    if (!isValidUuid(matchIdParam)) {
      throw createError({ statusCode: 400, statusMessage: 'matchId inválido.' })
    }
    match = await getMatchById(matchIdParam)
  } else if (slugParam) {
    match = await getMatchBySlug(slugParam)
  } else {
    match = await getLatestPublishedMatch()
  }

  if (!match || !match.isPublished) {
    throw createError({ statusCode: 404, statusMessage: 'Jogo não encontrado.' })
  }

  const minX = parseOptionalNumber(query.minX)
  const maxX = parseOptionalNumber(query.maxX)
  const minY = parseOptionalNumber(query.minY)
  const maxY = parseOptionalNumber(query.maxY)

  const rawLimit = parseOptionalNumber(query.limit) ?? 500
  const limit = Math.min(Math.max(Math.trunc(rawLimit), 1), 2000)

  const db = getDb()
  if (db) {
    const conditions: SQL[] = [eq(tags.match_id, match.id)]
    if (minX !== undefined) conditions.push(gte(tags.x, minX))
    if (maxX !== undefined) conditions.push(lte(tags.x, maxX))
    if (minY !== undefined) conditions.push(gte(tags.y, minY))
    if (maxY !== undefined) conditions.push(lte(tags.y, maxY))

    const [rows, stats] = await Promise.all([
      db
        .select()
        .from(tags)
        .where(and(...conditions))
        .orderBy(desc(tags.created_at))
        .limit(limit),
      getPlatformStats(match.id)
    ])

    const mapped: FanTag[] = rows.map((row) => {
      const owned = isTagOwnedByCaller(row, callerToken, activePassport)
      return {
        id: row.id,
        match_id: row.match_id,
        x: row.x,
        y: row.y,
        name: row.name,
        sector: row.sector,
        comment: row.comment,
        created_at:
          row.created_at instanceof Date ? row.created_at.toISOString() : String(row.created_at),
        ...(owned ? { story: row.story } : {}),
        is_owner: owned
      }
    })

    return {
      tags: mapped,
      total: stats.matchTags,
      stats,
      source: 'database'
    }
  }

  if (isDatabaseConfigured()) {
    throw createError({ statusCode: 503, statusMessage: 'Banco de dados indisponível.' })
  }

  const [localTags, stats] = await Promise.all([
    Promise.resolve(queryLocalTags(
      { matchId: match.id, minX, maxX, minY, maxY, limit },
      callerToken,
      activePassport?.id ?? null,
      activePassport?.keyDigest ?? null
    )),
    getPlatformStats(match.id)
  ])

  return {
    tags: localTags,
    total: stats.matchTags,
    stats,
    source: 'local'
  }
})
