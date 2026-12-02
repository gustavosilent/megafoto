import { eq } from 'drizzle-orm'
import { z } from 'zod'
import { tags } from '../../database/schema'
import { getDb } from '../../utils/db'
import { addLocalFanTag, findLocalTagByOwner } from '../../utils/demoStore'
import { getOrCreateOwnerToken } from '../../utils/ownerAuth'
import { findBlockedWord } from '../../utils/siteConfigStore'
import type { CreateTagApiResponse, FanTag } from '~/types/megafoto'

const createFanTagSchema = z.object({
  x: z.number().min(0).max(1),
  y: z.number().min(0).max(10),
  name: z.string().trim().min(1, 'Informe seu nome').max(80),
  sector: z.string().trim().min(1, 'Informe o setor').max(120),
  comment: z.string().trim().min(1, 'Escreva um comentário').max(280)
})

function sanitizeText(input: string): string {
  return input.replace(/[<>]/g, '').replace(/[\u0000-\u001F\u007F]/g, '').trim()
}

export default defineEventHandler(async (event): Promise<CreateTagApiResponse> => {
  const rawBody = await readBody(event)
  const parsed = createFanTagSchema.safeParse(rawBody)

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
    throw createError({
      statusCode: 400,
      statusMessage: 'Validation Error'
    })
  }

  // Filtro de palavras bloqueadas pelo painel admin
  const blocked = findBlockedWord(cleanName, cleanComment)
  if (blocked) {
    throw createError({
      statusCode: 422,
      statusMessage: 'Unprocessable Entity',
      message: 'Seu texto contém palavras não permitidas pela moderação.'
    })
  }

  const ownerToken = getOrCreateOwnerToken(event)
  const runtimeConfig = useRuntimeConfig(event)
  const db = getDb(runtimeConfig.databaseUrl)

  if (db) {
    try {
      const [existingOwn] = await db
        .select({ id: tags.id })
        .from(tags)
        .where(eq(tags.owner_token, ownerToken))
        .limit(1)

      if (existingOwn) {
        throw createError({
          statusCode: 409,
          statusMessage:
            'Apenas 1 marcação é permitida por sessão. Edite ou exclua seu pin dourado para marcar em outro lugar.',
          data: { existingTagId: existingOwn.id }
        })
      }

      const [inserted] = await db
        .insert(tags)
        .values({
          x: parsed.data.x,
          y: parsed.data.y,
          name: cleanName,
          sector: cleanSector,
          comment: cleanComment,
          owner_token: ownerToken
        })
        .returning()

      if (!inserted) {
        throw new Error('Insert returned no row')
      }

      const mapped: FanTag = {
        id: inserted.id,
        x: inserted.x,
        y: inserted.y,
        name: inserted.name,
        sector: inserted.sector,
        comment: inserted.comment,
        created_at:
          inserted.created_at instanceof Date
            ? inserted.created_at.toISOString()
            : String(inserted.created_at),
        is_owner: true
      }

      setResponseStatus(event, 201)
      return {
        tag: mapped,
        source: 'database'
      }
    } catch (err: unknown) {
      if (err && typeof err === 'object' && 'statusCode' in err) throw err
      // Fall back to persistent local JSON store if DB is unreachable
    }
  }

  const existingLocal = findLocalTagByOwner(ownerToken)
  if (existingLocal) {
    throw createError({
      statusCode: 409,
      statusMessage: 'Conflict',
      message:
        'Apenas 1 marcação é permitida por sessão. Edite ou exclua seu pin dourado para marcar em outro lugar.',
      data: { existingTagId: existingLocal.id }
    })
  }

  const created = addLocalFanTag(
    {
      x: parsed.data.x,
      y: parsed.data.y,
      name: cleanName,
      sector: cleanSector,
      comment: cleanComment
    },
    ownerToken
  )

  setResponseStatus(event, 201)
  return {
    tag: created,
    source: 'local'
  }
})
