import { count, sql } from 'drizzle-orm'
import { siteStats, tags } from '../../database/schema'
import { getDb } from '../../utils/db'
import { getLocalFanTagCount } from '../../utils/demoStore'
import { incrementLocalVisitors } from '../../utils/statsStore'
import type { VisitStatsApiResponse } from '~/types/megafoto'

export default defineEventHandler(async (event): Promise<VisitStatsApiResponse> => {
  const runtimeConfig = useRuntimeConfig(event)
  const db = getDb(runtimeConfig.databaseUrl)

  if (db) {
    try {
      const [upsertedRows, totalTagRows] = await Promise.all([
        db
          .insert(siteStats)
          .values({ key: 'global', visitors: 1 })
          .onConflictDoUpdate({
            target: siteStats.key,
            set: {
              visitors: sql`${siteStats.visitors} + 1`,
              updated_at: new Date()
            }
          })
          .returning(),
        db.select({ value: count() }).from(tags)
      ])

      return {
        visitors: Number(upsertedRows[0]?.visitors ?? 1),
        totalTags: Number(totalTagRows[0]?.value ?? 0),
        source: 'database'
      }
    } catch {
      // Fall back to persistent local JSON stats store when Postgres is unreachable
    }
  }

  const visitors = incrementLocalVisitors()
  const totalTags = getLocalFanTagCount()

  return {
    visitors,
    totalTags,
    source: 'local'
  }
})
