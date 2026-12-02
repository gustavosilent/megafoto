import { count, desc, eq } from 'drizzle-orm'
import { siteStats, tags } from '../../database/schema'
import { requireAdmin } from '../../utils/adminAuth'
import { getDb } from '../../utils/db'
import { getLocalFanTagCount, getLocalFanTags } from '../../utils/demoStore'
import { getSiteConfig } from '../../utils/siteConfigStore'
import { getLocalVisitors } from '../../utils/statsStore'
import type { AdminOverviewResponse, FanTag } from '~/types/megafoto'

export default defineEventHandler(async (event): Promise<AdminOverviewResponse> => {
  requireAdmin(event)

  const { texts, blockedWords } = getSiteConfig()
  const runtimeConfig = useRuntimeConfig(event)
  const db = getDb(runtimeConfig.databaseUrl)

  if (db) {
    try {
      const [rows, totalRows, statsRows] = await Promise.all([
        db.select().from(tags).orderBy(desc(tags.created_at)).limit(1000),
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
          row.created_at instanceof Date ? row.created_at.toISOString() : String(row.created_at)
      }))

      return {
        texts,
        blockedWords,
        tags: mapped,
        totalTags: Number(totalRows[0]?.value ?? mapped.length),
        visitors: Number(statsRows[0]?.visitors ?? 0)
      }
    } catch {
      // Fall back to local store
    }
  }

  return {
    texts,
    blockedWords,
    tags: getLocalFanTags({ limit: 1000 }),
    totalTags: getLocalFanTagCount(),
    visitors: getLocalVisitors()
  }
})
