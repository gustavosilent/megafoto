import { eq } from 'drizzle-orm'
import { tags } from '../../../database/schema'
import { requireAdmin } from '../../../utils/adminAuth'
import { getDb } from '../../../utils/db'
import { adminDeleteLocalFanTag } from '../../../utils/demoStore'

export default defineEventHandler(async (event) => {
  requireAdmin(event)

  const id = getRouterParam(event, 'id')?.trim()
  if (!id) {
    throw createError({ statusCode: 400, statusMessage: 'ID ausente.' })
  }

  const runtimeConfig = useRuntimeConfig(event)
  const db = getDb(runtimeConfig.databaseUrl)

  if (db) {
    try {
      const deleted = await db.delete(tags).where(eq(tags.id, id)).returning({ id: tags.id })
      if (!deleted.length) {
        throw createError({ statusCode: 404, statusMessage: 'Marcação não encontrada.' })
      }
      return { deleted: true, id }
    } catch (err: unknown) {
      if (err && typeof err === 'object' && 'statusCode' in err) throw err
    }
  }

  const ok = adminDeleteLocalFanTag(id)
  if (!ok) {
    throw createError({ statusCode: 404, statusMessage: 'Marcação não encontrada.' })
  }

  return { deleted: true, id }
})
