import { eq } from 'drizzle-orm'
import { tags } from '../../database/schema'
import { getDb, isDatabaseConfigured } from '../../utils/db'
import { updateLocalTag } from '../../utils/localStore'
import { isValidUuid, sanitizePlainText } from '../../utils/moderation'
import { getOwnerToken } from '../../utils/ownerAuth'
import { isTagOwnedByCaller, resolveActivePassport } from '../../utils/passportAuth'
import { findBlockedWord } from '../../utils/siteConfigStore'
import { updateTagBodySchema } from '../../utils/validators'
import type { FanTag, UpdateTagApiResponse } from '~/types/megafoto'

export default defineEventHandler(async (event): Promise<UpdateTagApiResponse> => {
  const id = getRouterParam(event, 'id')?.trim() || ''
  if (!isValidUuid(id)) {
    throw createError({ statusCode: 400, statusMessage: 'ID de marcação inválido.' })
  }

  const rawBody = await readBody(event)
  const parsed = updateTagBodySchema.safeParse(rawBody)
  if (!parsed.success) {
    throw createError({
      statusCode: 400,
      statusMessage: 'Validation Error',
      data: parsed.error.flatten()
    })
  }

  const cleanName = sanitizePlainText(parsed.data.name)
  const cleanSector = sanitizePlainText(parsed.data.sector)
  const cleanComment = sanitizePlainText(parsed.data.comment)
  if (!cleanName || !cleanSector) {
    throw createError({ statusCode: 400, statusMessage: 'Validation Error' })
  }

  const blocked = await findBlockedWord(cleanName, cleanSector, cleanComment)
  if (blocked) {
    throw createError({
      statusCode: 422,
      statusMessage: 'Unprocessable Entity',
      message: 'Seu texto contém palavras não permitidas pela moderação.'
    })
  }

  const callerToken = getOwnerToken(event)
  const activePassport = await resolveActivePassport(event)
  const db = getDb()

  if (db) {
    const [existing] = await db.select().from(tags).where(eq(tags.id, id)).limit(1)
    if (!existing) {
      throw createError({ statusCode: 404, statusMessage: 'Tag not found' })
    }
    if (!isTagOwnedByCaller(existing, callerToken, activePassport)) {
      throw createError({
        statusCode: 403,
        statusMessage: 'Apenas o autor pode editar esta marcação.'
      })
    }

    const [updated] = await db
      .update(tags)
      .set({ story: null, name: cleanName, sector: cleanSector, comment: cleanComment })
      .where(eq(tags.id, id))
      .returning()

    if (!updated) {
      throw createError({ statusCode: 500, statusMessage: 'Failed to update tag' })
    }

    const mapped: FanTag = {
      id: updated.id,
      match_id: updated.match_id,
      x: updated.x,
      y: updated.y,
      name: updated.name,
      sector: updated.sector,
      comment: updated.comment,
      created_at:
        updated.created_at instanceof Date
          ? updated.created_at.toISOString()
          : String(updated.created_at),
      is_owner: true
    }

    return { tag: mapped, source: 'database' }
  }

  if (isDatabaseConfigured()) {
    throw createError({ statusCode: 503, statusMessage: 'Banco de dados indisponível.' })
  }

  const result = updateLocalTag(
    id,
    { name: cleanName, sector: cleanSector, comment: cleanComment },
    callerToken,
    false,
    activePassport?.id ?? null,
    activePassport?.keyDigest ?? null
  )

  if (result.status !== 'ok') {
    if (result.status === 'not_found') {
      throw createError({ statusCode: 404, statusMessage: 'Tag not found' })
    }
    throw createError({
      statusCode: 403,
      statusMessage: 'Apenas o autor pode editar esta marcação.'
    })
  }

  return { tag: result.tag, source: 'local' }
})
