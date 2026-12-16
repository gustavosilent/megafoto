import { z } from 'zod'
import { requireAdmin } from '../../../utils/adminAuth'
import { removeSubscriber } from '../../../utils/subscriberStore'

const deleteSchema = z.object({
  contact: z.string().trim().min(1).max(120)
})

export default defineEventHandler(async (event) => {
  requireAdmin(event)
  const raw = await readBody(event)
  const parsed = deleteSchema.safeParse(raw)
  if (!parsed.success) {
    throw createError({ statusCode: 400, statusMessage: 'Contato inválido.' })
  }

  const result = await removeSubscriber(parsed.data.contact)
  if (!result.deleted) {
    throw createError({ statusCode: 404, statusMessage: 'Inscrito não encontrado.' })
  }

  return { deleted: true, contact: parsed.data.contact }
})
