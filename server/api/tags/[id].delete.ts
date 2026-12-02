import { eq } from 'drizzle-orm'
import { tags } from '../../database/schema'
import { getDb } from '../../utils/db'
import { deleteLocalFanTag } from '../../utils/demoStore'
import { getOwnerToken } from '../../utils/ownerAuth'
import type { DeleteTagApiResponse } from '~/types/megafoto'

export default defineEventHandler(async (event): Promise<DeleteTagApiResponse> => {
  const id = getRouterParam(event, 'id')?.trim()
  if (!id) {
    throw createError({ statusCode: 400, statusMessage: 'Missing tag ID' })
  }

  const callerToken = getOwnerToken(event)
  const runtimeConfig = useRuntimeConfig(event)
  const db = getDb(runtimeConfig.databaseUrl)

  if (db) {
    try {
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
    } catch (err: unknown) {
      if (err && typeof err === 'object' && 'statusCode' in err) throw err
      // Fall through to local store if DB is unreachable
    }
  }

  const result = deleteLocalFanTag(id, callerToken)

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
