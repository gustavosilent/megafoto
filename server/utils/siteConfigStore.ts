import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import type { SiteTextsConfig } from '~/types/megafoto'

const LOCAL_CONFIG_PATH = resolve(process.cwd(), '.data/config.json')

export interface PersistedSiteConfig {
  texts: SiteTextsConfig
  blockedWords: string[]
}

export const DEFAULT_SITE_TEXTS: SiteTextsConfig = {
  splashTitle: 'GRÊMIO',
  headerBrand: 'DALEVUELTA',
  headerSub: '360° MEGAFOTOPRO',
  headerRightTitle: 'ARENA DO GRÊMIO',
  headerRightSub: 'DUCKER',
  homeTeam: 'GRE',
  homeScore: '3',
  awayTeam: 'MIR',
  awayScore: '0',
  matchMinute: "84'",
  posterBrand: 'MEGAFOTO // DALEVUELTA // DUCKER',
  posterVenue: 'ARENA DO GRÊMIO'
}

const DEFAULT_BLOCKED_WORDS = ['idiota', 'palavrao', 'spam']

let cachedConfig: PersistedSiteConfig | null = null

function persistConfig(cfg: PersistedSiteConfig): void {
  try {
    mkdirSync(dirname(LOCAL_CONFIG_PATH), { recursive: true })
    const tmp = `${LOCAL_CONFIG_PATH}.tmp`
    writeFileSync(tmp, JSON.stringify(cfg, null, 2), 'utf-8')
    renameSync(tmp, LOCAL_CONFIG_PATH)
  } catch {
    // Keep in-memory fallback if filesystem is read-only
  }
}

export function getSiteConfig(): PersistedSiteConfig {
  if (cachedConfig) return cachedConfig

  if (existsSync(LOCAL_CONFIG_PATH)) {
    try {
      const raw = readFileSync(LOCAL_CONFIG_PATH, 'utf-8')
      const parsed = JSON.parse(raw) as Partial<PersistedSiteConfig>
      cachedConfig = {
        texts: { ...DEFAULT_SITE_TEXTS, ...(parsed.texts ?? {}) },
        blockedWords: Array.isArray(parsed.blockedWords)
          ? parsed.blockedWords
              .map((w) => String(w).trim().toLowerCase())
              .filter(Boolean)
          : [...DEFAULT_BLOCKED_WORDS]
      }
      return cachedConfig
    } catch {
      // Fall through to default seed
    }
  }

  cachedConfig = {
    texts: { ...DEFAULT_SITE_TEXTS },
    blockedWords: [...DEFAULT_BLOCKED_WORDS]
  }
  persistConfig(cachedConfig)
  return cachedConfig
}

export function updateSiteConfig(patch: {
  texts?: Partial<SiteTextsConfig>
  blockedWords?: string[]
}): PersistedSiteConfig {
  const current = getSiteConfig()
  const nextTexts: SiteTextsConfig = {
    ...current.texts,
    ...(patch.texts ?? {})
  }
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

  cachedConfig = {
    texts: nextTexts,
    blockedWords: nextBlocked
  }
  persistConfig(cachedConfig)
  return cachedConfig
}

function normalizeForMatch(input: string): string {
  return input
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
}

export function findBlockedWord(...inputs: string[]): string | null {
  const { blockedWords } = getSiteConfig()
  if (!blockedWords.length) return null

  const combined = normalizeForMatch(inputs.join(' '))
  for (const rawWord of blockedWords) {
    const word = normalizeForMatch(rawWord).trim()
    if (!word) continue
    const escaped = word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    const boundaryRegex = new RegExp(`(?:^|[^a-z0-9])${escaped}(?:$|[^a-z0-9])`, 'i')
    if (boundaryRegex.test(combined)) {
      return rawWord
    }
  }
  return null
}
