import { z } from 'zod'
import { isAdminConfigured, setAdminSessionCookie, verifyAdminPassword } from '../../utils/adminAuth'
import { assertRateLimit } from '../../utils/rateLimit'

const loginSchema = z.object({
  password: z.string().min(1)
})

export default defineEventHandler(async (event) => {
  assertRateLimit(event, { bucket: 'admin-login', limit: 10, windowMs: 15 * 60_000 })

  if (!isAdminConfigured(event)) {
    throw createError({
      statusCode: 503,
      statusMessage: 'ADMIN_PASSWORD não configurada no servidor.'
    })
  }

  const body = await readBody(event)
  const parsed = loginSchema.safeParse(body)
  if (!parsed.success) {
    throw createError({ statusCode: 400, statusMessage: 'Informe a senha de administrador.' })
  }

  if (!verifyAdminPassword(event, parsed.data.password)) {
    throw createError({ statusCode: 401, statusMessage: 'Senha incorreta.' })
  }

  setAdminSessionCookie(event)
  return { authenticated: true }
})
