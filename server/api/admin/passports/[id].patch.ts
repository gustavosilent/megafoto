import { z } from 'zod'
import { requireAdmin } from '../../../utils/adminAuth'
import { isValidUuid } from '../../../utils/moderation'
import { setAdminPassportStatus } from '../../../utils/passportStore'

const schema = z.object({
  status: z.enum(['active', 'deactivated'])
})

export default defineEventHandler(async (event) => {
  requireAdmin(event)
  const id = getRouterParam(event, 'id')?.trim() || ''
  if (!isValidUuid(id)) {
    throw createError({ statusCode: 400, message: 'ID de passaporte inválido.' })
  }
  const body = await readValidatedBody(event, schema.parse)
  const updated = await setAdminPassportStatus(id, body.status)
  return { passport: updated }
})
