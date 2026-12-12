import { eq } from 'drizzle-orm'
import { matches, tags } from '../../../database/schema'
import { requireAdmin } from '../../../utils/adminAuth'
import { getDb, isDatabaseConfigured } from '../../../utils/db'
import { updateLocalTag } from '../../../utils/localStore'
import { isValidUuid, sanitizePlainText } from '../../../utils/moderation'
import { updateTagBodySchema } from '../../../utils/validators'
import type { FanTag } from '~/types/megafoto'

export default defineEventHandler(async (event): Promise<{ tag: FanTag }> => {
  requireAdmin(event)

  const id = getRouterParam(event, 'id')?.trim() || ''
  if (!isValidUuid(id)) {
    throw createError({ statusCode: 400, statusMessage: 'ID inválido.' })
  }

  const rawBody = await readBody(event)
  const parsed = updateTagBodySchema.safeParse(rawBody)
  if (!parsed.success) {
    throw createError({
      statusCode: 400,
      statusMessage: 'Dados inválidos.',
      data: parsed.error.flatten()
    })
  }

  const cleanName = sanitizePlainText(parsed.data.name)
  const cleanSector = sanitizePlainText(parsed.data.sector)
  const cleanComment = sanitizePlainText(parsed.data.comment)
  if (!cleanName || !cleanSector || !cleanComment) {
    throw createError({ statusCode: 400, statusMessage: 'Preencha nome, setor e recado.' })
  }

  const db = getDb()
  if (db) {
    const [updated] = await db
      .update(tags)
      .set({ name: cleanName, sector: cleanSector, comment: cleanComment })
      .where(eq(tags.id, id))
      .returning()

    if (!updated) {
      throw createError({ statusCode: 404, statusMessage: 'Marcação não encontrada.' })
    }

    const [matchRow] = await db
      .select({ title: matches.title, slug: matches.slug })
      .from(matches)
      .where(eq(matches.id, updated.match_id))
      .limit(1)

    return {
      tag: {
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
        match_title: matchRow?.title,
        match_slug: matchRow?.slug
      }
    }
  }

  if (isDatabaseConfigured()) {
    throw createError({ statusCode: 503, statusMessage: 'Banco de dados indisponível.' })
  }

  const res = updateLocalTag(
    id,
    { name: cleanName, sector: cleanSector, comment: cleanComment },
    null,
    true
  )
  if (res.status !== 'ok') {
    throw createError({ statusCode: 404, statusMessage: 'Marcação não encontrada.' })
  }

  return { tag: res.tag }
})
