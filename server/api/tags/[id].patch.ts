import { eq } from 'drizzle-orm'
import { z } from 'zod'
import { tags } from '../../database/schema'
import { getDb } from '../../utils/db'
import { updateLocalFanTag } from '../../utils/demoStore'
import { getOwnerToken } from '../../utils/ownerAuth'
import { findBlockedWord } from '../../utils/siteConfigStore'
import type { FanTag, UpdateTagApiResponse } from '~/types/megafoto'

const updateFanTagSchema = z.object({
  name: z.string().trim().min(1, 'Informe seu nome').max(80),
  sector: z.string().trim().min(1, 'Informe o setor').max(120),
  comment: z.string().trim().min(1, 'Escreva um comentário').max(280)
})

function sanitizeText(input: string): string {
  return input.replace(/[<>]/g, '').replace(/[\u0000-\u001F\u007F]/g, '').trim()
}

export default defineEventHandler(async (event): Promise<UpdateTagApiResponse> => {
  const id = getRouterParam(event, 'id')?.trim()
  if (!id) {
    throw createError({ statusCode: 400, statusMessage: 'Missing tag ID' })
  }

  const rawBody = await readBody(event)
  const parsed = updateFanTagSchema.safeParse(rawBody)
  if (!parsed.success) {
    throw createError({
      statusCode: 400,
      statusMessage: 'Validation Error',
      data: parsed.error.flatten()
    })
  }

  const cleanName = sanitizeText(parsed.data.name)
  const cleanSector = sanitizeText(parsed.data.sector)
  const cleanComment = sanitizeText(parsed.data.comment)
  if (!cleanName || !cleanSector || !cleanComment) {
    throw createError({ statusCode: 400, statusMessage: 'Validation Error' })
  }

  const blocked = findBlockedWord(cleanName, cleanComment)
  if (blocked) {
    throw createError({
      statusCode: 422,
      statusMessage: 'Unprocessable Entity',
      message: 'Seu texto contém palavras não permitidas pela moderação.'
    })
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
          statusMessage: 'Apenas o autor pode editar esta marcação.'
        })
      }

      const [updated] = await db
        .update(tags)
        .set({ name: cleanName, sector: cleanSector, comment: cleanComment })
        .where(eq(tags.id, id))
        .returning()

      if (!updated) {
        throw createError({ statusCode: 500, statusMessage: 'Failed to update tag' })
      }

      const mapped: FanTag = {
        id: updated.id,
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
    } catch (err: unknown) {
      if (err && typeof err === 'object' && 'statusCode' in err) throw err
      // Fall through to local store if DB is unreachable
    }
  }

  const result = updateLocalFanTag(
    id,
    { name: cleanName, sector: cleanSector, comment: cleanComment },
    callerToken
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
