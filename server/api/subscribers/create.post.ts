import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { eq } from 'drizzle-orm'
import { z } from 'zod'
import { siteConfig } from '../../database/schema'
import { getDb, isDatabaseConfigured } from '../../utils/db'
import { assertRateLimit } from '../../utils/rateLimit'

const SUBSCRIBERS_CONFIG_KEY = 'match_subscribers'
const LOCAL_SUBSCRIBERS_FILE = resolve(process.cwd(), '.data/subscribers.json')

const subscribeBodySchema = z.object({
  contact: z
    .string()
    .trim()
    .min(5, 'Informe um WhatsApp ou e-mail válido.')
    .max(120, 'Contato muito longo.'),
  matchSlug: z.string().trim().max(80).optional(),
  source: z.string().trim().max(40).optional()
})

interface SubscriberEntry {
  contact: string
  channel: 'email' | 'whatsapp'
  matchSlug: string
  source: string
  createdAt: string
}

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

function readLocalSubscribers(): SubscriberEntry[] {
  try {
    if (!existsSync(LOCAL_SUBSCRIBERS_FILE)) return []
    const parsed = JSON.parse(readFileSync(LOCAL_SUBSCRIBERS_FILE, 'utf8'))
    return Array.isArray(parsed) ? (parsed as SubscriberEntry[]) : []
  } catch {
    return []
  }
}

function writeLocalSubscribers(list: SubscriberEntry[]): void {
  mkdirSync(dirname(LOCAL_SUBSCRIBERS_FILE), { recursive: true })
  writeFileSync(LOCAL_SUBSCRIBERS_FILE, JSON.stringify(list, null, 2), 'utf8')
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

  const db = getDb()
  if (db) {
    const [existing] = await db
      .select()
      .from(siteConfig)
      .where(eq(siteConfig.key, SUBSCRIBERS_CONFIG_KEY))
      .limit(1)

    let list: SubscriberEntry[] = []
    if (existing?.value) {
      try {
        const parsedList = JSON.parse(existing.value)
        if (Array.isArray(parsedList)) list = parsedList as SubscriberEntry[]
      } catch {
        list = []
      }
    }

    const alreadyExists = list.some((item) => item.contact === entry.contact)
    if (!alreadyExists) {
      list.push(entry)
      // Cap stored list to protect JSON row size
      const capped = list.slice(-5000)
      const serialized = JSON.stringify(capped)
      if (existing) {
        await db
          .update(siteConfig)
          .set({ value: serialized, updated_at: new Date() })
          .where(eq(siteConfig.key, SUBSCRIBERS_CONFIG_KEY))
      } else {
        await db.insert(siteConfig).values({
          key: SUBSCRIBERS_CONFIG_KEY,
          value: serialized,
          updated_at: new Date()
        })
      }
    }

    return {
      ok: true,
      alreadySubscribed: alreadyExists,
      channel: entry.channel,
      source: 'database' as const
    }
  }

  if (isDatabaseConfigured()) {
    throw createError({ statusCode: 503, statusMessage: 'Banco de dados indisponível.' })
  }

  const localList = readLocalSubscribers()
  const alreadyExists = localList.some((item) => item.contact === entry.contact)
  if (!alreadyExists) {
    localList.push(entry)
    writeLocalSubscribers(localList.slice(-5000))
  }

  return {
    ok: true,
    alreadySubscribed: alreadyExists,
    channel: entry.channel,
    source: 'local' as const
  }
})
