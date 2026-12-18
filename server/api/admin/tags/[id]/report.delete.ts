import { eq } from 'drizzle-orm'
import { tags } from '../../../../database/schema'
import { requireAdmin } from '../../../../utils/adminAuth'
import { getDb } from '../../../../utils/db'
import { reportLocalTag } from '../../../../utils/localStore'
import { isValidUuid } from '../../../../utils/moderation'

export default defineEventHandler(async event => {
  requireAdmin(event)
  const id = getRouterParam(event, 'id') || ''
  if (!isValidUuid(id)) throw createError({ statusCode: 400 })
  const db = getDb()
  const found = db
    ? (await db.update(tags).set({ reported: false }).where(eq(tags.id, id)).returning({ id: tags.id })).length
    : reportLocalTag(id, false)
  if (!found) throw createError({ statusCode: 404 })
  return { reported: false }
})
