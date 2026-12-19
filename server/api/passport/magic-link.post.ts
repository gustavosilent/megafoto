import { z } from 'zod'
import { sendPassportMagicLinkEmail } from '../../utils/mailer'
import { createPassportMagicLink, findActivePassportByEmail } from '../../utils/passportStore'
import { assertRateLimit } from '../../utils/rateLimit'

const schema = z.object({
  email: z.string().trim().email('Informe um e-mail válido.').max(160)
})

function resolveOrigin(event: Parameters<typeof getRequestURL>[0]): string {
  const configured = String(useRuntimeConfig().public.siteUrl || '').replace(/\/+$/, '')
  if (configured) return configured
  const url = getRequestURL(event)
  return `${url.protocol}//${url.host}`
}

export default defineEventHandler(async (event) => {
  setHeader(event, 'Cache-Control', 'private, no-store')
  assertRateLimit(event, { bucket: 'passport-magic', limit: 8, windowMs: 300000 })
  const { email } = await readValidatedBody(event, schema.parse)
  const normalized = email.trim().toLowerCase()

  const neutralMessage = 'Se este e-mail estiver vinculado a um Passaporte ativo, enviamos um link de acesso.'
  const passport = await findActivePassportByEmail(normalized)
  if (!passport) {
    return { ok: true, message: neutralMessage }
  }

  const token = await createPassportMagicLink({
    passportId: passport.id,
    purpose: 'login',
    targetEmail: normalized
  })
  const magicUrl = `${resolveOrigin(event)}/passaporte?magic=${token}`
  await sendPassportMagicLinkEmail({
    to: normalized,
    url: magicUrl,
    purpose: 'login',
    displayName: passport.displayName
  })

  return { ok: true, message: neutralMessage }
})
