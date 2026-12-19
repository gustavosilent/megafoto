import { z } from 'zod'
import { sendPassportMagicLinkEmail } from '../../utils/mailer'
import { requireActivePassport } from '../../utils/passportAuth'
import {
  createPassportMagicLink,
  invalidatePassportMagicLink,
  isEmailTakenByOtherActivePassport
} from '../../utils/passportStore'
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
  assertRateLimit(event, { bucket: 'passport-email', limit: 8, windowMs: 300000 })
  const activePassport = await requireActivePassport(event)
  const { email } = await readValidatedBody(event, schema.parse)
  const normalized = email.trim().toLowerCase()

  const taken = await isEmailTakenByOtherActivePassport(normalized, activePassport.id)
  if (taken) {
    throw createError({
      statusCode: 409,
      message: 'Este e-mail já está vinculado a outro Passaporte ativo.'
    })
  }

  const token = await createPassportMagicLink({
    passportId: activePassport.id,
    purpose: 'verify_email',
    targetEmail: normalized
  })
  const magicUrl = `${resolveOrigin(event)}/passaporte?magic=${token}`
  let sent: { delivered: 'resend' | 'local' }
  try {
    sent = await sendPassportMagicLinkEmail({
      to: normalized,
      url: magicUrl,
      purpose: 'verify_email',
      displayName: activePassport.displayName
    })
  } catch (err) {
    await invalidatePassportMagicLink(token)
    throw err
  }

  return {
    ok: true,
    pendingEmail: normalized,
    delivered: sent.delivered,
    message: 'Enviamos um link de confirmação para esse e-mail. Abre em até 15 minutos para ativar a recuperação.'
  }
})
