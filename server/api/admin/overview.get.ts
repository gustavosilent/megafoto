import { and, count, desc, eq, ilike, or, sql, type SQL } from 'drizzle-orm'
import { matches, siteStats, tags } from '../../database/schema'
import { requireAdmin } from '../../utils/adminAuth'
import { getDb, isDatabaseConfigured } from '../../utils/db'
import { queryLocalTags } from '../../utils/localStore'
import { listAllMatchConfigs, listMatchSummaries } from '../../utils/matchStore'
import { isValidUuid } from '../../utils/moderation'
import { getSiteConfig } from '../../utils/siteConfigStore'
import { listSubscribers } from '../../utils/subscriberStore'
import { listAdminPassports } from '../../utils/passportStore'
import type { AdminOverviewResponse, FanTag } from '~/types/megafoto'

export default defineEventHandler(async (event): Promise<AdminOverviewResponse> => {
  requireAdmin(event)

  const query = getQuery(event)
  const q = typeof query.q === 'string' ? query.q.trim() : ''
  const matchId = typeof query.matchId === 'string' ? query.matchId.trim() : ''

  if (matchId && !isValidUuid(matchId)) {
    throw createError({ statusCode: 400, statusMessage: 'matchId inválido.' })
  }

  const [{ dictionary, blockedWords }, allMatches, matchSummaries, subscribers, passportsList] = await Promise.all([
    getSiteConfig(),
    listAllMatchConfigs({ publishedOnly: false }),
    listMatchSummaries({ publishedOnly: false }),
    listSubscribers(),
    listAdminPassports()
  ])

  const db = getDb()
  if (db) {
    const conditions: SQL[] = []
    if (matchId) conditions.push(eq(tags.match_id, matchId))
    if (q) {
      const pattern = `%${q}%`
      const searchCond = or(
        ilike(tags.name, pattern),
        ilike(tags.sector, pattern),
        ilike(tags.comment, pattern),
        ilike(matches.title, pattern),
        ilike(matches.slug, pattern),
        sql`${tags.id}::text ILIKE ${pattern}`
      )
      if (searchCond) conditions.push(searchCond)
    }

    const baseSelect = db
      .select({
        id: tags.id,
        story: tags.story,
        reported: tags.reported,
        match_id: tags.match_id,
        x: tags.x,
        y: tags.y,
        name: tags.name,
        sector: tags.sector,
        comment: tags.comment,
        created_at: tags.created_at,
        match_title: matches.title,
        match_slug: matches.slug
      })
      .from(tags)
      .innerJoin(matches, eq(tags.match_id, matches.id))

    const filteredSelect = conditions.length > 0 ? baseSelect.where(and(...conditions)) : baseSelect

    const [rows, totalTagRows, globalStatsRows] = await Promise.all([
      filteredSelect.orderBy(desc(tags.reported), desc(tags.created_at)).limit(1000),
      db.select({ value: count() }).from(tags),
      db.select({ visitors: siteStats.visitors }).from(siteStats).where(eq(siteStats.key, 'global')).limit(1)
    ])

    const mappedTags: FanTag[] = rows.map((row) => ({
      id: row.id,
      story: row.story,
      reported: row.reported,
      match_id: row.match_id,
      x: row.x,
      y: row.y,
      name: row.name,
      sector: row.sector,
      comment: row.comment,
      created_at:
        row.created_at instanceof Date ? row.created_at.toISOString() : String(row.created_at),
      match_title: row.match_title,
      match_slug: row.match_slug
    }))

    return {
      dictionary,
      blockedWords,
      matches: allMatches,
      matchSummaries,
      tags: mappedTags,
      subscribers,
      passports: passportsList,
      stats: {
        globalVisitors: Number(globalStatsRows[0]?.visitors ?? 0),
        globalTags: Number(totalTagRows[0]?.value ?? mappedTags.length),
        totalMatches: allMatches.length
      }
    }
  }

  if (isDatabaseConfigured()) {
    throw createError({ statusCode: 503, statusMessage: 'Banco de dados indisponível.' })
  }

  const allLocalTags = queryLocalTags({ limit: 5000 })
  const filteredLocalTags = queryLocalTags({
    matchId: matchId || undefined,
    q: q || undefined,
    includeReports: true,
    limit: 1000
  })
  const globalVisitors = matchSummaries.reduce((acc, m) => acc + m.matchVisitors, 0)

  return {
    dictionary,
    blockedWords,
    matches: allMatches,
    matchSummaries,
    tags: filteredLocalTags,
    subscribers,
    passports: passportsList,
    stats: {
      globalVisitors,
      globalTags: allLocalTags.length,
      totalMatches: allMatches.length
    }
  }
})
