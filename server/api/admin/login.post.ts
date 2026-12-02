import { z } from 'zod'
import { setAdminSessionCookie, verifyAdminPassword } from '../../utils/adminAuth'

const loginSchema = z.object({
  password: z.string().min(1)
})

export default defineEventHandler(async (event) => {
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
