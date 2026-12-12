import { requireAdmin } from '../../../utils/adminAuth'
import { createMatchConfig } from '../../../utils/matchStore'
import { upsertMatchSchema } from '../../../utils/validators'

export default defineEventHandler(async (event) => {
  requireAdmin(event)

  const body = await readBody(event)
  const parsed = upsertMatchSchema.safeParse(body)
  if (!parsed.success) {
    throw createError({
      statusCode: 400,
      statusMessage: 'Dados do jogo inválidos.',
      data: parsed.error.flatten()
    })
  }

  const created = await createMatchConfig(parsed.data)
  setResponseStatus(event, 201)
  return { match: created }
})
