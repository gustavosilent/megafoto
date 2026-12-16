import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { eq } from 'drizzle-orm'
import { siteConfig } from '../database/schema'
import { getDb, isDatabaseConfigured } from './db'
import type { SubscriberEntry } from '~/types/megafoto'

const SUBSCRIBERS_CONFIG_KEY = 'match_subscribers'
const LOCAL_SUBSCRIBERS_FILE = resolve(process.cwd(), '.data/subscribers.json')
const MAX_SUBSCRIBERS = 5000

function sanitizeSubscriberList(raw: unknown): SubscriberEntry[] {
  if (!Array.isArray(raw)) return []
  return raw
    .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
    .map((item) => ({
      contact: String(item.contact ?? '').trim(),
      channel: (item.channel === 'whatsapp' ? 'whatsapp' : 'email') as 'email' | 'whatsapp',
      matchSlug: String(item.matchSlug ?? 'latest'),
      source: String(item.source ?? 'poster_modal'),
      createdAt: String(item.createdAt ?? new Date().toISOString())
    }))
    .filter((item) => item.contact.length > 0)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
}

function readLocalSubscribers(): SubscriberEntry[] {
  try {
    if (!existsSync(LOCAL_SUBSCRIBERS_FILE)) return []
    return sanitizeSubscriberList(JSON.parse(readFileSync(LOCAL_SUBSCRIBERS_FILE, 'utf8')))
  } catch {
    return []
  }
}

function writeLocalSubscribers(list: SubscriberEntry[]): void {
  mkdirSync(dirname(LOCAL_SUBSCRIBERS_FILE), { recursive: true })
  writeFileSync(LOCAL_SUBSCRIBERS_FILE, JSON.stringify(list, null, 2), 'utf8')
}

export async function listSubscribers(): Promise<SubscriberEntry[]> {
  const db = getDb()
  if (db) {
    const [row] = await db
      .select()
      .from(siteConfig)
      .where(eq(siteConfig.key, SUBSCRIBERS_CONFIG_KEY))
      .limit(1)
    if (!row?.value) return []
    try {
      return sanitizeSubscriberList(JSON.parse(row.value))
    } catch {
      return []
    }
  }

  if (isDatabaseConfigured()) {
    return []
  }
  return readLocalSubscribers()
}

export async function addSubscriber(entry: SubscriberEntry): Promise<{
  alreadySubscribed: boolean
  source: 'database' | 'local'
}> {
  const db = getDb()
  if (db) {
    const [existing] = await db
      .select()
      .from(siteConfig)
      .where(eq(siteConfig.key, SUBSCRIBERS_CONFIG_KEY))
      .limit(1)

    const list = existing?.value
      ? (() => {
          try {
            return sanitizeSubscriberList(JSON.parse(existing.value))
          } catch {
            return []
          }
        })()
      : []

    const alreadySubscribed = list.some((item) => item.contact === entry.contact)
    if (!alreadySubscribed) {
      const next = [entry, ...list].slice(0, MAX_SUBSCRIBERS)
      const serialized = JSON.stringify(next)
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

    return { alreadySubscribed, source: 'database' }
  }

  if (isDatabaseConfigured()) {
    throw createError({ statusCode: 503, statusMessage: 'Banco de dados indisponível.' })
  }

  const localList = readLocalSubscribers()
  const alreadySubscribed = localList.some((item) => item.contact === entry.contact)
  if (!alreadySubscribed) {
    writeLocalSubscribers([entry, ...localList].slice(0, MAX_SUBSCRIBERS))
  }
  return { alreadySubscribed, source: 'local' }
}

export async function removeSubscriber(contact: string): Promise<{ deleted: boolean }> {
  const target = contact.trim()
  if (!target) return { deleted: false }

  const db = getDb()
  if (db) {
    const [existing] = await db
      .select()
      .from(siteConfig)
      .where(eq(siteConfig.key, SUBSCRIBERS_CONFIG_KEY))
      .limit(1)
    if (!existing?.value) return { deleted: false }
    let list: SubscriberEntry[] = []
    try {
      list = sanitizeSubscriberList(JSON.parse(existing.value))
    } catch {
      list = []
    }
    const next = list.filter((item) => item.contact !== target)
    if (next.length === list.length) return { deleted: false }

    await db
      .update(siteConfig)
      .set({ value: JSON.stringify(next), updated_at: new Date() })
      .where(eq(siteConfig.key, SUBSCRIBERS_CONFIG_KEY))
    return { deleted: true }
  }

  if (isDatabaseConfigured()) {
    throw createError({ statusCode: 503, statusMessage: 'Banco de dados indisponível.' })
  }

  const localList = readLocalSubscribers()
  const next = localList.filter((item) => item.contact !== target)
  if (next.length === localList.length) return { deleted: false }
  writeLocalSubscribers(next)
  return { deleted: true }
}
