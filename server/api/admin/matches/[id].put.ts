import { requireAdmin } from '../../../utils/adminAuth'
import { updateMatchConfig } from '../../../utils/matchStore'
import { isValidUuid } from '../../../utils/moderation'
import { upsertMatchSchema } from '../../../utils/validators'

export default defineEventHandler(async (event) => {
  requireAdmin(event)

  const id = getRouterParam(event, 'id')?.trim() || ''
  if (!isValidUuid(id)) {
    throw createError({ statusCode: 400, statusMessage: 'ID de jogo inválido.' })
  }

  const body = await readBody(event)
  const parsed = upsertMatchSchema.partial().safeParse(body)
  if (!parsed.success) {
    throw createError({
      statusCode: 400,
      statusMessage: 'Dados do jogo inválidos.',
      data: parsed.error.flatten()
    })
  }

  const updated = await updateMatchConfig(id, parsed.data)
  if (!updated) {
    throw createError({ statusCode: 404, statusMessage: 'Jogo não encontrado.' })
  }

  return { match: updated }
})
