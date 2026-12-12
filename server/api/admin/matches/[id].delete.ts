import { requireAdmin } from '../../../utils/adminAuth'
import { deleteMatchConfig } from '../../../utils/matchStore'
import { isValidUuid } from '../../../utils/moderation'

export default defineEventHandler(async (event) => {
  requireAdmin(event)

  const id = getRouterParam(event, 'id')?.trim() || ''
  if (!isValidUuid(id)) {
    throw createError({ statusCode: 400, statusMessage: 'ID de jogo inválido.' })
  }

  const res = await deleteMatchConfig(id)
  if (!res.deleted) {
    throw createError({
      statusCode: res.reason?.includes('único') ? 409 : 404,
      statusMessage: res.reason || 'Não foi possível excluir o jogo.'
    })
  }

  return { deleted: true, id }
})
