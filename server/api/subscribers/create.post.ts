import { z } from 'zod'
import { assertRateLimit } from '../../utils/rateLimit'
import { addSubscriber } from '../../utils/subscriberStore'
import type { SubscriberEntry } from '~/types/megafoto'

const subscribeBodySchema = z.object({
  contact: z
    .string()
    .trim()
    .min(5, 'Informe um WhatsApp ou e-mail válido.')
    .max(120, 'Contato muito longo.'),
  matchSlug: z.string().trim().max(80).optional(),
  source: z.string().trim().max(40).optional()
})

function classifyContact(raw: string): { normalized: string; channel: 'email' | 'whatsapp' } | null {
  const trimmed = raw.trim()
  if (/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(trimmed)) {
    return { normalized: trimmed.toLowerCase(), channel: 'email' }
  }
  const digits = trimmed.replace(/\D/g, '')
  if (digits.length >= 10 && digits.length <= 15) {
    return { normalized: digits, channel: 'whatsapp' }
  }
  return null
}

export default defineEventHandler(async (event) => {
  assertRateLimit(event, { bucket: 'subscriber-create', limit: 8, windowMs: 10 * 60_000 })

  const rawBody = await readBody(event)
  const parsed = subscribeBodySchema.safeParse(rawBody)
  if (!parsed.success) {
    throw createError({
      statusCode: 400,
      statusMessage: 'Validation Error',
      message: parsed.error.issues[0]?.message || 'Informe um WhatsApp ou e-mail válido.'
    })
  }

  const classified = classifyContact(parsed.data.contact)
  if (!classified) {
    throw createError({
      statusCode: 400,
      statusMessage: 'Validation Error',
      message: 'Informe um e-mail válido ou WhatsApp com DDD.'
    })
  }

  const entry: SubscriberEntry = {
    contact: classified.normalized,
    channel: classified.channel,
    matchSlug: parsed.data.matchSlug || 'latest',
    source: parsed.data.source || 'poster_modal',
    createdAt: new Date().toISOString()
  }

  const result = await addSubscriber(entry)

  return {
    ok: true,
    alreadySubscribed: result.alreadySubscribed,
    channel: entry.channel,
    source: result.source
  }
})
