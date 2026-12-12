import { eq } from 'drizzle-orm'
import { tags } from '../../../database/schema'
import { requireAdmin } from '../../../utils/adminAuth'
import { getDb, isDatabaseConfigured } from '../../../utils/db'
import { deleteLocalTag } from '../../../utils/localStore'
import { isValidUuid } from '../../../utils/moderation'

export default defineEventHandler(async (event) => {
  requireAdmin(event)

  const id = getRouterParam(event, 'id')?.trim() || ''
  if (!isValidUuid(id)) {
    throw createError({ statusCode: 400, statusMessage: 'ID inválido.' })
  }

  const db = getDb()
  if (db) {
    const deleted = await db.delete(tags).where(eq(tags.id, id)).returning({ id: tags.id })
    if (!deleted.length) {
      throw createError({ statusCode: 404, statusMessage: 'Marcação não encontrada.' })
    }
    return { deleted: true, id }
  }

  if (isDatabaseConfigured()) {
    throw createError({ statusCode: 503, statusMessage: 'Banco de dados indisponível.' })
  }

  const res = deleteLocalTag(id, null, true)
  if (res.status !== 'ok') {
    throw createError({ statusCode: 404, statusMessage: 'Marcação não encontrada.' })
  }

  return { deleted: true, id }
})
