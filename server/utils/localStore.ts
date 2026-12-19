import { randomUUID } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import {
  DEFAULT_MATCH_SECTORS,
  DEFAULT_PLATFORM_DICTIONARY,
  sanitizePlatformDictionary
} from '~/shared/defaults'
import type {
  CreateFanTagRequest,
  FanTag,
  MatchConfig,
  MatchSector,
  PlatformDictionary,
  PlatformStats,
  UpdateFanTagRequest,
  UpsertMatchRequest
} from '~/types/megafoto'

const LOCAL_STORE_PATH = resolve(process.cwd(), '.data/store.json')
const LEGACY_CONFIG_PATH = resolve(process.cwd(), '.data/config.json')
const LEGACY_TAGS_PATH = resolve(process.cwd(), '.data/tags.json')
const LEGACY_STATS_PATH = resolve(process.cwd(), '.data/stats.json')
const LOCAL_META_PATH = resolve(process.cwd(), 'photos/tiles/meta.json')

export interface StoredLocalReaction {
  actor: string
  passportId?: string | null
}

export interface StoredLocalBadge {
  matchId: string
  revision: string
  challengeId: string
  owner: string
  passportId?: string | null
}

export interface StoredLocalPassport {
  id: string
  keyDigest: string
  displayName: string
  autoFillName: boolean
  recoveryEmail: string | null
  emailVerifiedAt: string | null
  status: 'active' | 'deactivated'
  deactivatedAt: string | null
  createdAt: string
  lastSeenAt: string
}

export interface StoredLocalPassportSession {
  tokenDigest: string
  passportId: string
  expiresAt: string
  createdAt: string
}

export interface StoredLocalMagicLink {
  tokenDigest: string
  passportId: string
  purpose: 'login' | 'verify_email'
  targetEmail: string
  expiresAt: string
  usedAt: string | null
  createdAt: string
}

interface StoredLocalTag {
  story?: string | null
  reactions?: Array<string | StoredLocalReaction>
  passport?: string | null
  passport_id?: string | null
  reported?: boolean
  id: string
  match_id: string
  x: number
  y: number
  name: string
  sector: string
  comment: string
  owner_token: string | null
  created_at: string
}

type Invitation = typeof import('../database/schema').invitations.$inferSelect

interface LocalStoreSnapshot {
  badges?: StoredLocalBadge[]
  invitations?: Invitation[]
  passports?: StoredLocalPassport[]
  passportSessions?: StoredLocalPassportSession[]
  passportMagicLinks?: StoredLocalMagicLink[]
  matches: MatchConfig[]
  tags: StoredLocalTag[]
  globalVisitors: number
  dictionary: PlatformDictionary
  blockedWords: string[]
}

const DEFAULT_BLOCKED_WORDS = ['idiota', 'palavrao', 'spam']

let cachedStore: LocalStoreSnapshot | null = null

function readLocalTilesMeta(): { width: number; height: number; tileSize: number } {
  if (existsSync(LOCAL_META_PATH)) {
    try {
      const parsed = JSON.parse(readFileSync(LOCAL_META_PATH, 'utf-8')) as {
        width?: number
        height?: number
        tileSize?: number
      }
      if (parsed.width && parsed.height && parsed.width > 0 && parsed.height > 0) {
        return {
          width: Math.trunc(parsed.width),
          height: Math.trunc(parsed.height),
          tileSize: parsed.tileSize && parsed.tileSize > 0 ? Math.trunc(parsed.tileSize) : 256
        }
      }
    } catch {
      // ignore invalid meta
    }
  }
  return { width: 16384, height: 6256, tileSize: 256 }
}

function buildInitialStore(): LocalStoreSnapshot {
  const nowIso = new Date().toISOString()
  const meta = readLocalTilesMeta()

  let dictionary: PlatformDictionary = { ...DEFAULT_PLATFORM_DICTIONARY }
  let blockedWords: string[] = [...DEFAULT_BLOCKED_WORDS]
  let legacyTexts: Record<string, string> = {}

  if (existsSync(LEGACY_CONFIG_PATH)) {
    try {
      const raw = JSON.parse(readFileSync(LEGACY_CONFIG_PATH, 'utf-8')) as {
        texts?: Record<string, string>
        blockedWords?: string[]
      }
      if (raw.texts) {
        dictionary = sanitizePlatformDictionary(undefined, raw.texts)
        legacyTexts = raw.texts
      }
      if (Array.isArray(raw.blockedWords) && raw.blockedWords.length) {
        blockedWords = raw.blockedWords
          .map((w) => String(w).trim().toLowerCase())
          .filter(Boolean)
      }
    } catch {
      // use defaults
    }
  }

  let legacyVisitors = 0
  if (existsSync(LEGACY_STATS_PATH)) {
    try {
      const raw = JSON.parse(readFileSync(LEGACY_STATS_PATH, 'utf-8')) as { visitors?: number }
      if (typeof raw.visitors === 'number' && Number.isFinite(raw.visitors) && raw.visitors >= 0) {
        legacyVisitors = Math.trunc(raw.visitors)
      }
    } catch {
      // ignore
    }
  }

  const defaultMatchId = '00000000-0000-4000-8000-000000000001'
  const homeTeam = legacyTexts.homeTeam || 'GRE'
  const awayTeam = legacyTexts.awayTeam || 'MIR'

  const defaultMatch: MatchConfig = {
    id: defaultMatchId,
    slug: 'jogo-principal',
    title: `${homeTeam} × ${awayTeam}`,
    matchDate: nowIso,
    isPublished: true,
    isFeatured: true,
    tilesBaseUrl: '/tiles',
    previewImageUrl: null,
    imageWidth: meta.width,
    imageHeight: meta.height,
    tileSize: meta.tileSize,
    wrapHorizontal: false,
    homeTeam,
    homeScore: legacyTexts.homeScore || '3',
    awayTeam,
    awayScore: legacyTexts.awayScore || '0',
    matchMinute: legacyTexts.matchMinute || "84'",
    venue: legacyTexts.headerRightTitle || 'ARENA DO GRÊMIO',
    competition: legacyTexts.headerRightSub || '',
    splashTitle: legacyTexts.splashTitle || null,
    headerRightTitle: legacyTexts.headerRightTitle || null,
    headerRightSub: legacyTexts.headerRightSub || null,
    posterVenue: legacyTexts.posterVenue || null,
    seoTitle: null,
    seoDescription: null,
    sectors: DEFAULT_MATCH_SECTORS.map((s) => ({ ...s })),
    textOverrides: {},
    visitors: legacyVisitors,
    createdAt: nowIso,
    updatedAt: nowIso
  }

  let initialTags: StoredLocalTag[] = [
    {
      id: '10000000-0000-4000-8000-000000000001',
      match_id: defaultMatchId,
      x: 0.63,
      y: 0.305,
      name: 'BRUNO CARVALHO',
      sector: 'SETOR SUL / SUPERIOR',
      comment: 'Que atmosfera sensacional na arquibancada!',
      owner_token: null,
      created_at: new Date(Date.now() - 1000 * 60 * 8).toISOString()
    },
    {
      id: '10000000-0000-4000-8000-000000000002',
      match_id: defaultMatchId,
      x: 0.45,
      y: 0.2,
      name: 'TIAGO SILVEIRA',
      sector: 'SETOR CENTRAL',
      comment: 'Noite histórica na arquibancada!',
      owner_token: null,
      created_at: new Date(Date.now() - 1000 * 60 * 14).toISOString()
    }
  ]

  if (existsSync(LEGACY_TAGS_PATH)) {
    try {
      const parsed = JSON.parse(readFileSync(LEGACY_TAGS_PATH, 'utf-8')) as Array<{
        id?: string
        x?: number
        y?: number
        name?: string
        sector?: string
        comment?: string
        owner_token?: string | null
        created_at?: string
      }>
      if (Array.isArray(parsed) && parsed.length > 0) {
        initialTags = parsed.map((item) => ({
          id: item.id || randomUUID(),
          match_id: defaultMatchId,
          x: Number(item.x ?? 0.5),
          y: Number(item.y ?? 0.2),
          name: String(item.name ?? 'TORCEDOR'),
          sector: String(item.sector ?? 'SETOR SUL'),
          comment: String(item.comment ?? ''),
          owner_token: item.owner_token ?? null,
          created_at: item.created_at || nowIso
        }))
      }
    } catch {
      // use clean defaults
    }
  }

  return {
    matches: [defaultMatch],
    tags: initialTags,
    globalVisitors: legacyVisitors,
    dictionary,
    blockedWords
  }
}

function persistLocalStore(store: LocalStoreSnapshot): void {
  try {
    mkdirSync(dirname(LOCAL_STORE_PATH), { recursive: true })
    const tmpPath = `${LOCAL_STORE_PATH}.tmp`
    writeFileSync(tmpPath, JSON.stringify(store, null, 2), 'utf-8')
    renameSync(tmpPath, LOCAL_STORE_PATH)
  } catch {
    // Ignore read-only environments
  }
}

function loadLocalStore(): LocalStoreSnapshot {
  if (cachedStore) return cachedStore

  if (existsSync(LOCAL_STORE_PATH)) {
    try {
      const parsed = JSON.parse(readFileSync(LOCAL_STORE_PATH, 'utf-8')) as Partial<LocalStoreSnapshot>
      if (Array.isArray(parsed.matches) && parsed.matches.length > 0 && Array.isArray(parsed.tags)) {
        cachedStore = {
          badges: parsed.badges || [],
          invitations: parsed.invitations || [],
          passports: parsed.passports || [],
          passportSessions: parsed.passportSessions || [],
          passportMagicLinks: parsed.passportMagicLinks || [],
          matches: parsed.matches,
          tags: parsed.tags,
          globalVisitors: typeof parsed.globalVisitors === 'number' ? parsed.globalVisitors : 0,
          dictionary: sanitizePlatformDictionary(parsed.dictionary),
          blockedWords: Array.isArray(parsed.blockedWords)
            ? parsed.blockedWords
            : [...DEFAULT_BLOCKED_WORDS]
        }
        return cachedStore
      }
    } catch {
      // Re-seed cleanly
    }
  }

  cachedStore = buildInitialStore()
  persistLocalStore(cachedStore)
  return cachedStore
}

export function getLocalDictionaryConfig(): {
  dictionary: PlatformDictionary
  blockedWords: string[]
} {
  const store = loadLocalStore()
  return {
    dictionary: {
      ...store.dictionary,
      sponsor1: { ...store.dictionary.sponsor1 },
      sponsor2: { ...store.dictionary.sponsor2 }
    },
    blockedWords: [...store.blockedWords]
  }
}

export function updateLocalDictionaryConfig(patch: {
  dictionary?: Partial<PlatformDictionary>
  blockedWords?: string[]
}): { dictionary: PlatformDictionary; blockedWords: string[] } {
  const store = loadLocalStore()
  if (patch.dictionary) {
    store.dictionary = sanitizePlatformDictionary({
      ...store.dictionary,
      ...patch.dictionary,
      sponsor1: patch.dictionary.sponsor1 ?? store.dictionary.sponsor1,
      sponsor2: patch.dictionary.sponsor2 ?? store.dictionary.sponsor2
    })
  }
  if (patch.blockedWords !== undefined) {
    store.blockedWords = Array.from(
      new Set(
        patch.blockedWords
          .map((w) => w.trim().toLowerCase())
          .filter((w) => w.length > 0 && w.length <= 60)
      )
    )
  }
  persistLocalStore(store)
  return getLocalDictionaryConfig()
}

export function listLocalMatches(): MatchConfig[] {
  const store = loadLocalStore()
  return [...store.matches].sort((a, b) => {
    if (a.isFeatured !== b.isFeatured) return a.isFeatured ? -1 : 1
    const dateA = Date.parse(a.matchDate || a.createdAt)
    const dateB = Date.parse(b.matchDate || b.createdAt)
    return dateB - dateA
  })
}

export function createLocalMatch(input: UpsertMatchRequest): MatchConfig {
  const store = loadLocalStore()
  const nowIso = new Date().toISOString()

  if (store.matches.some((m) => m.slug === input.slug)) {
    throw createError({ statusCode: 409, statusMessage: 'Já existe um jogo com este slug.' })
  }

  if (input.isFeatured) {
    for (const m of store.matches) m.isFeatured = false
  }

  const created: MatchConfig = {
    id: randomUUID(),
    slug: input.slug,
    title: input.title,
    matchDate: input.matchDate ?? nowIso,
    isPublished: input.isPublished,
    isFeatured: input.isFeatured,
    tilesBaseUrl: input.tilesBaseUrl.replace(/\/+$/, ''),
    previewImageUrl: input.previewImageUrl ?? null,
    imageWidth: input.imageWidth,
    imageHeight: input.imageHeight,
    tileSize: input.tileSize,
    wrapHorizontal: input.wrapHorizontal,
    homeTeam: input.homeTeam,
    homeScore: input.homeScore,
    awayTeam: input.awayTeam,
    awayScore: input.awayScore,
    matchMinute: input.matchMinute,
    venue: input.venue,
    competition: input.competition ?? '',
    splashTitle: input.splashTitle ?? null,
    headerRightTitle: input.headerRightTitle ?? null,
    headerRightSub: input.headerRightSub ?? null,
    posterVenue: input.posterVenue ?? null,
    seoTitle: input.seoTitle ?? null,
    seoDescription: input.seoDescription ?? null,
    sectors: input.sectors.length
      ? input.sectors.map((s: MatchSector) => ({ ...s }))
      : DEFAULT_MATCH_SECTORS.map((s) => ({ ...s })),
    textOverrides: { ...(input.textOverrides ?? {}) },
    visitors: 0,
    createdAt: nowIso,
    updatedAt: nowIso
  }

  store.matches.unshift(created)
  persistLocalStore(store)
  return created
}

export function updateLocalMatch(
  id: string,
  input: Partial<UpsertMatchRequest>
): MatchConfig | null {
  const store = loadLocalStore()
  const existing = store.matches.find((m) => m.id === id)
  if (!existing) return null

  if (input.slug && input.slug !== existing.slug) {
    if (store.matches.some((m) => m.slug === input.slug && m.id !== id)) {
      throw createError({ statusCode: 409, statusMessage: 'Já existe um jogo com este slug.' })
    }
    existing.slug = input.slug
  }

  if (input.isFeatured) {
    for (const m of store.matches) {
      if (m.id !== id) m.isFeatured = false
    }
  }

  if (input.title !== undefined) existing.title = input.title
  if (input.matchDate !== undefined) existing.matchDate = input.matchDate
  if (input.isPublished !== undefined) existing.isPublished = input.isPublished
  if (input.isFeatured !== undefined) existing.isFeatured = input.isFeatured
  if (input.tilesBaseUrl !== undefined) {
    existing.tilesBaseUrl = input.tilesBaseUrl.replace(/\/+$/, '')
  }
  if (input.previewImageUrl !== undefined) existing.previewImageUrl = input.previewImageUrl
  if (input.imageWidth !== undefined) existing.imageWidth = input.imageWidth
  if (input.imageHeight !== undefined) existing.imageHeight = input.imageHeight
  if (input.tileSize !== undefined) existing.tileSize = input.tileSize
  if (input.wrapHorizontal !== undefined) existing.wrapHorizontal = input.wrapHorizontal
  if (input.homeTeam !== undefined) existing.homeTeam = input.homeTeam
  if (input.homeScore !== undefined) existing.homeScore = input.homeScore
  if (input.awayTeam !== undefined) existing.awayTeam = input.awayTeam
  if (input.awayScore !== undefined) existing.awayScore = input.awayScore
  if (input.matchMinute !== undefined) existing.matchMinute = input.matchMinute
  if (input.venue !== undefined) existing.venue = input.venue
  if (input.competition !== undefined) existing.competition = input.competition
  if (input.splashTitle !== undefined) existing.splashTitle = input.splashTitle
  if (input.headerRightTitle !== undefined) existing.headerRightTitle = input.headerRightTitle
  if (input.headerRightSub !== undefined) existing.headerRightSub = input.headerRightSub
  if (input.posterVenue !== undefined) existing.posterVenue = input.posterVenue
  if (input.seoTitle !== undefined) existing.seoTitle = input.seoTitle
  if (input.seoDescription !== undefined) existing.seoDescription = input.seoDescription
  if (input.sectors !== undefined) existing.sectors = input.sectors.map((s) => ({ ...s }))
  if (input.textOverrides !== undefined) existing.textOverrides = { ...input.textOverrides }
  existing.updatedAt = new Date().toISOString()

  persistLocalStore(store)
  return existing
}

export function deleteLocalMatch(id: string): { deleted: boolean; reason?: string } {
  const store = loadLocalStore()
  if (store.matches.length <= 1) {
    return { deleted: false, reason: 'Não é possível excluir o único jogo cadastrado.' }
  }
  const idx = store.matches.findIndex((m) => m.id === id)
  if (idx === -1) return { deleted: false, reason: 'Jogo não encontrado.' }
  store.matches.splice(idx, 1)
  store.tags = store.tags.filter((t) => t.match_id !== id)
  store.badges = store.badges?.filter(b => b.matchId !== id)
  persistLocalStore(store)
  return { deleted: true }
}

export function getLocalPlatformStats(matchId: string): PlatformStats {
  const store = loadLocalStore()
  const match = store.matches.find((m) => m.id === matchId)
  const matchTags = store.tags.filter((t) => t.match_id === matchId).length
  return {
    matchVisitors: match?.visitors ?? 0,
    globalVisitors: store.globalVisitors,
    matchTags,
    globalTags: store.tags.length
  }
}

export function incrementLocalVisits(matchId: string): PlatformStats {
  const store = loadLocalStore()
  const match = store.matches.find((m) => m.id === matchId)
  if (match) match.visitors += 1
  store.globalVisitors += 1
  persistLocalStore(store)
  return getLocalPlatformStats(matchId)
}

export function normalizeLocalReactions(raw?: Array<string | StoredLocalReaction>): StoredLocalReaction[] {
  if (!Array.isArray(raw)) return []
  return raw.map((item) => typeof item === 'string' ? { actor: item, passportId: null } : item)
}

function isLocalTagOwned(
  record: StoredLocalTag,
  callerToken: string | null,
  activePassportId: string | null,
  activePassportDigest: string | null = null
): boolean {
  if (activePassportId) {
    if (record.passport_id === activePassportId) return true
    if (activePassportDigest && record.passport === activePassportDigest) return true
  }
  if (callerToken && record.owner_token && record.owner_token === callerToken) {
    if (!record.passport_id && !record.passport) return true
    if (activePassportId && record.passport_id === activePassportId) return true
    if (activePassportDigest && record.passport === activePassportDigest) return true
  }
  return false
}

function toPublicTag(
  record: StoredLocalTag,
  callerToken: string | null,
  matchesById: Map<string, MatchConfig>,
  activePassportId: string | null = null,
  activePassportDigest: string | null = null
): FanTag {
  const m = matchesById.get(record.match_id)
  const owned = isLocalTagOwned(record, callerToken, activePassportId, activePassportDigest)
  return {
    id: record.id,
    match_id: record.match_id,
    x: record.x,
    y: record.y,
    name: record.name,
    sector: record.sector,
    comment: record.comment,
    created_at: record.created_at,
    ...(owned ? { story: record.story } : {}),
    is_owner: owned,
    match_title: m?.title,
    match_slug: m?.slug
  }
}

export function reportLocalTag(id: string, reported = true): boolean {
  const store = loadLocalStore()
  const tag = store.tags.find(t => t.id === id)
  if (!tag || (reported && !store.matches.some(m => m.id === tag.match_id && m.isPublished))) return false
  tag.reported = reported
  persistLocalStore(store)
  return true
}

export function queryLocalTags(
  filter: {
    matchId?: string
    minX?: number
    maxX?: number
    minY?: number
    maxY?: number
    id?: string
    includeReports?: boolean
    q?: string
    limit?: number
  },
  callerToken: string | null = null,
  activePassportId: string | null = null,
  activePassportDigest: string | null = null
): FanTag[] {
  const store = loadLocalStore()
  const byId = new Map(store.matches.map((m) => [m.id, m]))
  const limit = filter.limit ?? 500
  const search = filter.q?.trim().toLowerCase()

  return store.tags
    .filter((tag) => {
      if (filter.id && tag.id !== filter.id) return false
      if (filter.matchId && tag.match_id !== filter.matchId) return false
      if (filter.minX !== undefined && tag.x < filter.minX) return false
      if (filter.maxX !== undefined && tag.x > filter.maxX) return false
      if (filter.minY !== undefined && tag.y < filter.minY) return false
      if (filter.maxY !== undefined && tag.y > filter.maxY) return false
      if (search) {
        const m = byId.get(tag.match_id)
        const hay = `${tag.name} ${tag.sector} ${tag.comment} ${tag.id} ${m?.title ?? ''} ${m?.slug ?? ''}`.toLowerCase()
        if (!hay.includes(search)) return false
      }
      return true
    })
    .sort((a, b) => filter.includeReports ? Number(!!b.reported) - Number(!!a.reported) : 0)
    .slice(0, limit)
    .map(record => ({
      ...toPublicTag(record, callerToken, byId, activePassportId, activePassportDigest),
      ...(filter.includeReports ? { reported: !!record.reported, story: record.story } : {})
    }))
}

export function findLocalTagByMatchAndOwner(
  matchId: string,
  ownerToken: string | null,
  activePassportId: string | null = null,
  activePassportDigest: string | null = null
): FanTag | null {
  if (!ownerToken && !activePassportId) return null
  const store = loadLocalStore()
  const byId = new Map(store.matches.map((m) => [m.id, m]))
  const found = store.tags.find((t) => t.match_id === matchId && (
    (ownerToken && t.owner_token === ownerToken) ||
    (activePassportId && (t.passport_id === activePassportId || (activePassportDigest && t.passport === activePassportDigest)))
  ))
  return found ? toPublicTag(found, ownerToken, byId, activePassportId, activePassportDigest) : null
}

export function localStories() {
  const store = loadLocalStore()
  store.badges ??= []
  return { rows: store.tags, badges: store.badges, save: () => persistLocalStore(store) }
}

export function localPassportStore() {
  const store = loadLocalStore()
  store.passports ??= []
  store.passportSessions ??= []
  store.passportMagicLinks ??= []
  store.badges ??= []
  return {
    tags: store.tags,
    badges: store.badges,
    passports: store.passports,
    sessions: store.passportSessions,
    magicLinks: store.passportMagicLinks,
    matches: store.matches,
    save: () => persistLocalStore(store)
  }
}

export function localPassport() {
  const store = loadLocalStore()
  return {
    owned(owner: string) {
      return store.tags.filter(t => t.owner_token === owner)
        .map(t => ({ id: t.id, matchId: t.match_id, passport: t.passport ?? undefined, passportId: t.passport_id ?? undefined }))
    },
    link(id: string, owner: string, passport: string, move = false, passportId: string | null = null) {
      const row = store.tags.find(t => t.id === id && t.owner_token === owner)
      if (!row) return false
      if (!move && ((row.passport && row.passport !== passport) || (row.passport_id && passportId && row.passport_id !== passportId))) {
        return 'conflict'
      }
      row.passport = passport
      if (passportId) row.passport_id = passportId
      persistLocalStore(store)
      return true
    },
    cards(passport: string, passportId: string | null = null) {
      return store.tags.filter(t => (passportId && t.passport_id === passportId) || t.passport === passport)
        .map(t => ({ id: t.id, matchId: t.match_id }))
    }
  }
}

export function localInvitations() {
  const store = loadLocalStore()
  store.invitations ??= []
  return { rows: store.invitations, save: () => persistLocalStore(store) }
}

export function addLocalTag(
  payload: CreateFanTagRequest,
  ownerToken: string,
  invite?: Invitation,
  passport?: { id: string; keyDigest: string } | null
): FanTag {
  const store = loadLocalStore()
  const byId = new Map(store.matches.map((m) => [m.id, m]))
  const created: StoredLocalTag = {
    id: randomUUID(),
    match_id: payload.matchId,
    x: payload.x,
    y: payload.y,
    name: payload.name.trim(),
    sector: payload.sector.trim(),
    comment: payload.comment.trim(),
    owner_token: ownerToken,
    passport_id: passport?.id ?? null,
    passport: passport?.keyDigest ?? null,
    created_at: new Date().toISOString()
  }
  if (invite) {
    invite.tagId = created.id
    invite.state = 'claimed'
  }
  store.tags.unshift(created)
  persistLocalStore(store)
  return toPublicTag(created, ownerToken, byId, passport?.id ?? null, passport?.keyDigest ?? null)
}

export function updateLocalTag(
  id: string,
  payload: UpdateFanTagRequest,
  callerToken: string | null,
  asAdmin = false,
  activePassportId: string | null = null,
  activePassportDigest: string | null = null
): { status: 'ok'; tag: FanTag } | { status: 'not_found' | 'forbidden' } {
  const store = loadLocalStore()
  const existing = store.tags.find((t) => t.id === id)
  if (!existing) return { status: 'not_found' }
  if (!asAdmin && !isLocalTagOwned(existing, callerToken, activePassportId, activePassportDigest)) {
    return { status: 'forbidden' }
  }

  existing.name = payload.name.trim()
  existing.sector = payload.sector.trim()
  existing.comment = payload.comment.trim()
  existing.story = null
  existing.reactions = []
  persistLocalStore(store)
  const byId = new Map(store.matches.map((m) => [m.id, m]))
  return { status: 'ok', tag: toPublicTag(existing, callerToken, byId, activePassportId, activePassportDigest) }
}

export function deleteLocalTag(
  id: string,
  callerToken: string | null,
  asAdmin = false,
  activePassportId: string | null = null,
  activePassportDigest: string | null = null
): { status: 'ok' } | { status: 'not_found' | 'forbidden' } {
  const store = loadLocalStore()
  const idx = store.tags.findIndex((t) => t.id === id)
  if (idx === -1) return { status: 'not_found' }
  const existing = store.tags[idx]!
  if (!asAdmin && !isLocalTagOwned(existing, callerToken, activePassportId, activePassportDigest)) {
    return { status: 'forbidden' }
  }

  store.tags.splice(idx, 1)
  persistLocalStore(store)
  return { status: 'ok' }
}
