import { and, eq, inArray } from 'drizzle-orm'
import { matches, tags } from '../../../database/schema'
import { getDb } from '../../../utils/db'
import { reportLocalTag } from '../../../utils/localStore'
import { isValidUuid } from '../../../utils/moderation'
import { assertRateLimit } from '../../../utils/rateLimit'

export default defineEventHandler(async event => {
  assertRateLimit(event, { bucket: 'report', limit: 10, windowMs: 300000 })
  const id = getRouterParam(event, 'id') || ''
  if (!isValidUuid(id)) throw createError({ statusCode: 400 })
  const db = getDb()
  const found = db
    ? (await db.update(tags).set({ reported: true }).where(and(
        eq(tags.id, id),
        inArray(tags.match_id, db.select({ id: matches.id }).from(matches).where(eq(matches.is_published, true)))
      )).returning({ id: tags.id })).length
    : reportLocalTag(id)
  if (!found) throw createError({ statusCode: 404 })
  return { reported: true }
})
