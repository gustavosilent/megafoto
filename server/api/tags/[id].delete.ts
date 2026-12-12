import { eq } from 'drizzle-orm'
import { tags } from '../../database/schema'
import { getDb, isDatabaseConfigured } from '../../utils/db'
import { deleteLocalTag } from '../../utils/localStore'
import { isValidUuid } from '../../utils/moderation'
import { getOwnerToken } from '../../utils/ownerAuth'
import type { DeleteTagApiResponse } from '~/types/megafoto'

export default defineEventHandler(async (event): Promise<DeleteTagApiResponse> => {
  const id = getRouterParam(event, 'id')?.trim() || ''
  if (!isValidUuid(id)) {
    throw createError({ statusCode: 400, statusMessage: 'ID de marcação inválido.' })
  }

  const callerToken = getOwnerToken(event)
  const db = getDb()

  if (db) {
    const [existing] = await db.select().from(tags).where(eq(tags.id, id)).limit(1)
    if (!existing) {
      throw createError({ statusCode: 404, statusMessage: 'Tag not found' })
    }
    if (!callerToken || !existing.owner_token || existing.owner_token !== callerToken) {
      throw createError({
        statusCode: 403,
        statusMessage: 'Forbidden',
        message: 'Apenas o autor pode excluir esta marcação.'
      })
    }

    await db.delete(tags).where(eq(tags.id, id))
    return { deleted: true, id, source: 'database' }
  }

  if (isDatabaseConfigured()) {
    throw createError({ statusCode: 503, statusMessage: 'Banco de dados indisponível.' })
  }

  const result = deleteLocalTag(id, callerToken, false)
  if (result.status === 'not_found') {
    throw createError({ statusCode: 404, statusMessage: 'Tag not found' })
  }
  if (result.status === 'forbidden') {
    throw createError({
      statusCode: 403,
      statusMessage: 'Forbidden',
      message: 'Apenas o autor pode excluir esta marcação.'
    })
  }

  return { deleted: true, id, source: 'local' }
})
