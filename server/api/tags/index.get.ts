import { and, count, desc, eq, gte, lte, type SQL } from 'drizzle-orm'
import { siteStats, tags } from '../../database/schema'
import { getDb } from '../../utils/db'
import { getLocalFanTagCount, getLocalFanTags } from '../../utils/demoStore'
import { getOwnerToken } from '../../utils/ownerAuth'
import { getLocalVisitors } from '../../utils/statsStore'
import type { FanTag, TagsApiResponse } from '~/types/megafoto'

function parseOptionalNumber(raw: unknown): number | undefined {
  if (raw === undefined || raw === null || raw === '') return undefined
  const num = Number(raw)
  return Number.isFinite(num) ? num : undefined
}

export default defineEventHandler(async (event): Promise<TagsApiResponse> => {
  const query = getQuery(event)
  const runtimeConfig = useRuntimeConfig(event)
  const callerToken = getOwnerToken(event)

  const minX = parseOptionalNumber(query.minX)
  const maxX = parseOptionalNumber(query.maxX)
  const minY = parseOptionalNumber(query.minY)
  const maxY = parseOptionalNumber(query.maxY)

  const rawLimit = parseOptionalNumber(query.limit) ?? 500
  const limit = Math.min(Math.max(Math.trunc(rawLimit), 1), 2000)

  const db = getDb(runtimeConfig.databaseUrl)
  if (db) {
    try {
      const conditions: SQL[] = []
      if (minX !== undefined) conditions.push(gte(tags.x, minX))
      if (maxX !== undefined) conditions.push(lte(tags.x, maxX))
      if (minY !== undefined) conditions.push(gte(tags.y, minY))
      if (maxY !== undefined) conditions.push(lte(tags.y, maxY))

      const baseQuery = db.select().from(tags)
      const filteredQuery = conditions.length > 0 ? baseQuery.where(and(...conditions)) : baseQuery
      const [rows, totalRows, statsRows] = await Promise.all([
        filteredQuery.orderBy(desc(tags.created_at)).limit(limit),
        db.select({ value: count() }).from(tags),
        db.select().from(siteStats).where(eq(siteStats.key, 'global')).limit(1)
      ])

      const mapped: FanTag[] = rows.map((row) => ({
        id: row.id,
        x: row.x,
        y: row.y,
        name: row.name,
        sector: row.sector,
        comment: row.comment,
        created_at:
          row.created_at instanceof Date ? row.created_at.toISOString() : String(row.created_at),
        is_owner: Boolean(callerToken && row.owner_token && row.owner_token === callerToken)
      }))

      const totalCount = Number(totalRows[0]?.value ?? mapped.length)
      const visitors = Number(statsRows[0]?.visitors ?? 0)

      return {
        tags: mapped,
        total: totalCount,
        visitors,
        source: 'database'
      }
    } catch {
      // Fall back to persistent local JSON store when Postgres is unreachable
    }
  }

  const localTags = getLocalFanTags({ minX, maxX, minY, maxY, limit }, callerToken)
  return {
    tags: localTags,
    total: getLocalFanTagCount(),
    visitors: getLocalVisitors(),
    source: 'local'
  }
})
