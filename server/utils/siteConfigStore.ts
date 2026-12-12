import { sql } from 'drizzle-orm'
import { sanitizePlatformDictionary } from '~/shared/defaults'
import type { PlatformDictionary } from '~/types/megafoto'
import { getDb, isDatabaseConfigured } from './db'
import { getLocalDictionaryConfig, updateLocalDictionaryConfig } from './localStore'
import { findBlockedWordInText } from './moderation'

export interface PersistedSiteConfig {
  dictionary: PlatformDictionary
  blockedWords: string[]
}

const DEFAULT_BLOCKED_WORDS = ['idiota', 'palavrao', 'spam']
const CONFIG_KEY = 'main'

let cachedConfig: PersistedSiteConfig | null = null
let cachedAt = 0
let tableReady = false
const CACHE_TTL_MS = 10_000

interface LegacyStoredShape {
  texts?: Partial<Record<string, string>>
  dictionary?: Partial<PlatformDictionary> & { headerSub?: unknown }
  blockedWords?: unknown[]
}

function normalizeConfig(parsed: LegacyStoredShape): PersistedSiteConfig {
  return {
    dictionary: sanitizePlatformDictionary(parsed.dictionary, parsed.texts ?? {}),
    blockedWords: Array.isArray(parsed.blockedWords)
      ? parsed.blockedWords.map((w) => String(w).trim().toLowerCase()).filter(Boolean)
      : [...DEFAULT_BLOCKED_WORDS]
  }
}

async function ensureConfigTable(db: NonNullable<ReturnType<typeof getDb>>): Promise<void> {
  if (tableReady) return
  await db.execute(
    sql`CREATE TABLE IF NOT EXISTS site_config (key text PRIMARY KEY, value text NOT NULL, updated_at timestamptz NOT NULL DEFAULT now())`
  )
  tableReady = true
}

async function readDbConfig(): Promise<PersistedSiteConfig | null> {
  const db = getDb()
  if (!db) return null
  await ensureConfigTable(db)
  const result = await db.execute(sql`SELECT value FROM site_config WHERE key = ${CONFIG_KEY} LIMIT 1`)
  const row = (result.rows as Array<{ value: string }> | undefined)?.[0]
  return row ? normalizeConfig(JSON.parse(row.value) as LegacyStoredShape) : null
}

async function writeDbConfig(cfg: PersistedSiteConfig): Promise<void> {
  const db = getDb()
  if (!db) return
  await ensureConfigTable(db)
  const value = JSON.stringify(cfg)
  await db.execute(
    sql`INSERT INTO site_config (key, value, updated_at) VALUES (${CONFIG_KEY}, ${value}, now())
        ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = now()`
  )
}

export async function getSiteConfig(): Promise<PersistedSiteConfig> {
  const dbConfigured = isDatabaseConfigured()
  if (cachedConfig && (!dbConfigured || Date.now() - cachedAt < CACHE_TTL_MS)) {
    return cachedConfig
  }

  if (dbConfigured) {
    const fromDb = await readDbConfig()
    if (fromDb) {
      cachedConfig = fromDb
      cachedAt = Date.now()
      return fromDb
    }
    const seed = normalizeConfig({})
    await writeDbConfig(seed)
    cachedConfig = seed
    cachedAt = Date.now()
    return seed
  }

  cachedConfig = getLocalDictionaryConfig()
  cachedAt = Date.now()
  return cachedConfig
}

export async function updateSiteConfig(patch: {
  dictionary?: Partial<PlatformDictionary>
  blockedWords?: string[]
}): Promise<PersistedSiteConfig> {
  const current = await getSiteConfig()
  const nextDictionary: PlatformDictionary = sanitizePlatformDictionary({
    ...current.dictionary,
    ...(patch.dictionary ?? {}),
    sponsor1: patch.dictionary?.sponsor1 ?? current.dictionary.sponsor1,
    sponsor2: patch.dictionary?.sponsor2 ?? current.dictionary.sponsor2
  })
  const nextBlocked =
    patch.blockedWords !== undefined
      ? Array.from(
          new Set(
            patch.blockedWords
              .map((w) => w.trim().toLowerCase())
              .filter((w) => w.length > 0 && w.length <= 60)
          )
        )
      : current.blockedWords

  const next: PersistedSiteConfig = { dictionary: nextDictionary, blockedWords: nextBlocked }

  if (isDatabaseConfigured()) {
    await writeDbConfig(next)
  } else {
    updateLocalDictionaryConfig(next)
  }

  cachedConfig = next
  cachedAt = Date.now()
  return next
}

export async function findBlockedWord(...inputs: string[]): Promise<string | null> {
  const { blockedWords } = await getSiteConfig()
  return findBlockedWordInText(blockedWords, ...inputs)
}
