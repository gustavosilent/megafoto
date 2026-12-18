import { and, count, desc, eq, ne, sql } from 'drizzle-orm'
import { DEFAULT_MATCH_SECTORS } from '~/shared/defaults'
import type {
  MatchConfig,
  MatchSector,
  MatchSummary,
  PlatformDictionary,
  PlatformStats,
  UpsertMatchRequest
} from '~/types/megafoto'
import { matches, siteStats, tags, type MatchRecord } from '../database/schema'
import { getDb, isDatabaseConfigured } from './db'
import {
  createLocalMatch,
  deleteLocalMatch,
  getLocalPlatformStats,
  incrementLocalVisits,
  listLocalMatches,
  queryLocalTags,
  updateLocalMatch
} from './localStore'

function parseSectors(raw: string): MatchSector[] {
  try {
    const parsed = JSON.parse(raw)
    if (Array.isArray(parsed) && parsed.length > 0) {
      return parsed
        .filter((s) => s && typeof s.label === 'string' && typeof s.x === 'number' && typeof s.y === 'number')
        .map((s, idx) => ({
          id: String(s.id || `sector-${idx + 1}`),
          challenge: s.challenge, challenges: s.challenges, region: s.region,
          label: String(s.label).trim(),
          shortLabel: String(s.shortLabel || s.label).trim(),
          x: Number(s.x),
          y: Number(s.y),
          zoom: Number(s.zoom ?? 2.5)
        }))
    }
  } catch {
    // use defaults
  }
  return DEFAULT_MATCH_SECTORS.map((s) => ({ ...s }))
}

function parseOverrides(raw: string): Partial<PlatformDictionary> {
  try {
    const parsed = JSON.parse(raw)
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      return parsed as Partial<PlatformDictionary>
    }
  } catch {
    // empty overrides
  }
  return {}
}

export function mapMatchRecord(row: MatchRecord): MatchConfig {
  return {
    id: row.id,
    slug: row.slug,
    title: row.title,
    matchDate: row.match_date instanceof Date ? row.match_date.toISOString() : row.match_date ?? null,
    isPublished: row.is_published,
    isFeatured: row.is_featured,
    tilesBaseUrl: row.tiles_base_url.replace(/\/+$/, ''),
    previewImageUrl: row.preview_image_url ?? null,
    imageWidth: row.image_width,
    imageHeight: row.image_height,
    tileSize: row.tile_size,
    wrapHorizontal: row.wrap_horizontal,
    homeTeam: row.home_team,
    homeScore: row.home_score,
    awayTeam: row.away_team,
    awayScore: row.away_score,
    matchMinute: row.match_minute,
    venue: row.venue,
    competition: row.competition,
    splashTitle: row.splash_title ?? null,
    headerRightTitle: row.header_right_title ?? null,
    headerRightSub: row.header_right_sub ?? null,
    posterVenue: row.poster_venue ?? null,
    seoTitle: row.seo_title ?? null,
    seoDescription: row.seo_description ?? null,
    sectors: parseSectors(row.sectors_json),
    textOverrides: parseOverrides(row.text_overrides_json),
    visitors: row.visitors,
    createdAt: row.created_at instanceof Date ? row.created_at.toISOString() : String(row.created_at),
    updatedAt: row.updated_at instanceof Date ? row.updated_at.toISOString() : String(row.updated_at)
  }
}

export async function listAllMatchConfigs(options: { publishedOnly?: boolean } = {}): Promise<MatchConfig[]> {
  const db = getDb()
  if (db) {
    const base = db.select().from(matches)
    const filtered = options.publishedOnly ? base.where(eq(matches.is_published, true)) : base
    const rows = await filtered.orderBy(
      desc(matches.is_featured),
      sql`${matches.match_date} DESC NULLS LAST`,
      desc(matches.created_at)
    )
    return rows.map(mapMatchRecord)
  }

  const all = listLocalMatches()
  return options.publishedOnly ? all.filter((m) => m.isPublished) : all
}

export async function listMatchSummaries(options: { publishedOnly?: boolean } = {}): Promise<MatchSummary[]> {
  const db = getDb()
  if (db) {
    const [configs, tagCounts] = await Promise.all([
      listAllMatchConfigs(options),
      db.select({ match_id: tags.match_id, total: count() }).from(tags).groupBy(tags.match_id)
    ])
    const countMap = new Map(tagCounts.map((r) => [r.match_id, Number(r.total)]))
    return configs.map((m) => ({
      id: m.id,
      slug: m.slug,
    thumbnail: m.previewImageUrl,
      title: m.title,
      homeTeam: m.homeTeam,
      homeScore: m.homeScore,
      awayTeam: m.awayTeam,
      awayScore: m.awayScore,
      matchMinute: m.matchMinute,
      venue: m.venue,
      matchDate: m.matchDate,
      isPublished: m.isPublished,
      isFeatured: m.isFeatured,
      matchVisitors: m.visitors,
      matchTags: countMap.get(m.id) ?? 0
    }))
  }

  const configs = await listAllMatchConfigs(options)
  return configs.map((m) => ({
    id: m.id,
    slug: m.slug,
    thumbnail: m.previewImageUrl,
    title: m.title,
    homeTeam: m.homeTeam,
    homeScore: m.homeScore,
    awayTeam: m.awayTeam,
    awayScore: m.awayScore,
    matchMinute: m.matchMinute,
    venue: m.venue,
    matchDate: m.matchDate,
    isPublished: m.isPublished,
    isFeatured: m.isFeatured,
    matchVisitors: m.visitors,
    matchTags: queryLocalTags({ matchId: m.id, limit: 5000 }).length
  }))
}

export async function getLatestPublishedMatch(): Promise<MatchConfig | null> {
  const db = getDb()
  if (db) {
    const rows = await db
      .select()
      .from(matches)
      .where(eq(matches.is_published, true))
      .orderBy(
        desc(matches.is_featured),
        sql`${matches.match_date} DESC NULLS LAST`,
        desc(matches.created_at)
      )
      .limit(1)
    return rows[0] ? mapMatchRecord(rows[0]) : null
  }

  const published = listLocalMatches().filter((m) => m.isPublished)
  return published[0] ?? null
}

export async function getMatchBySlug(
  slug: string,
  options: { includeDrafts?: boolean } = {}
): Promise<MatchConfig | null> {
  const cleanSlug = slug.trim().toLowerCase()
  const db = getDb()
  if (db) {
    const whereClause = options.includeDrafts
      ? eq(matches.slug, cleanSlug)
      : and(eq(matches.slug, cleanSlug), eq(matches.is_published, true))
    const rows = await db.select().from(matches).where(whereClause).limit(1)
    return rows[0] ? mapMatchRecord(rows[0]) : null
  }

  const found = listLocalMatches().find((m) => m.slug === cleanSlug)
  if (!found) return null
  if (!options.includeDrafts && !found.isPublished) return null
  return found
}

export async function getMatchById(id: string): Promise<MatchConfig | null> {
  const db = getDb()
  if (db) {
    const rows = await db.select().from(matches).where(eq(matches.id, id)).limit(1)
    return rows[0] ? mapMatchRecord(rows[0]) : null
  }

  return listLocalMatches().find((m) => m.id === id) ?? null
}

export async function getPlatformStats(matchId: string): Promise<PlatformStats> {
  const db = getDb()
  if (db) {
    const [matchRows, globalStatsRows, matchTagRows, globalTagRows] = await Promise.all([
      db.select({ visitors: matches.visitors }).from(matches).where(eq(matches.id, matchId)).limit(1),
      db.select({ visitors: siteStats.visitors }).from(siteStats).where(eq(siteStats.key, 'global')).limit(1),
      db.select({ value: count() }).from(tags).where(eq(tags.match_id, matchId)),
      db.select({ value: count() }).from(tags)
    ])

    return {
      matchVisitors: Number(matchRows[0]?.visitors ?? 0),
      globalVisitors: Number(globalStatsRows[0]?.visitors ?? 0),
      matchTags: Number(matchTagRows[0]?.value ?? 0),
      globalTags: Number(globalTagRows[0]?.value ?? 0)
    }
  }

  return getLocalPlatformStats(matchId)
}

export async function recordMatchVisit(matchId: string): Promise<PlatformStats> {
  const db = getDb()
  if (db) {
    const [updatedMatch, updatedGlobal, matchTagRows, globalTagRows] = await Promise.all([
      db
        .update(matches)
        .set({
          visitors: sql`${matches.visitors} + 1`,
          updated_at: new Date()
        })
        .where(eq(matches.id, matchId))
        .returning({ visitors: matches.visitors }),
      db
        .insert(siteStats)
        .values({ key: 'global', visitors: 1 })
        .onConflictDoUpdate({
          target: siteStats.key,
          set: {
            visitors: sql`${siteStats.visitors} + 1`,
            updated_at: new Date()
          }
        })
        .returning({ visitors: siteStats.visitors }),
      db.select({ value: count() }).from(tags).where(eq(tags.match_id, matchId)),
      db.select({ value: count() }).from(tags)
    ])

    return {
      matchVisitors: Number(updatedMatch[0]?.visitors ?? 0),
      globalVisitors: Number(updatedGlobal[0]?.visitors ?? 0),
      matchTags: Number(matchTagRows[0]?.value ?? 0),
      globalTags: Number(globalTagRows[0]?.value ?? 0)
    }
  }

  return incrementLocalVisits(matchId)
}

export async function createMatchConfig(input: UpsertMatchRequest): Promise<MatchConfig> {
  const db = getDb()
  if (!db) {
    return createLocalMatch(input)
  }

  const [existingSlug] = await db
    .select({ id: matches.id })
    .from(matches)
    .where(eq(matches.slug, input.slug))
    .limit(1)

  if (existingSlug) {
    throw createError({ statusCode: 409, statusMessage: 'Já existe um jogo com este slug.' })
  }

  if (input.isFeatured) {
    await db.update(matches).set({ is_featured: false })
  }

  const [inserted] = await db
    .insert(matches)
    .values({
      slug: input.slug,
      title: input.title,
      match_date: input.matchDate ? new Date(input.matchDate) : new Date(),
      is_published: input.isPublished,
      is_featured: input.isFeatured,
      tiles_base_url: input.tilesBaseUrl.replace(/\/+$/, ''),
      preview_image_url: input.previewImageUrl ?? null,
      image_width: input.imageWidth,
      image_height: input.imageHeight,
      tile_size: input.tileSize,
      wrap_horizontal: input.wrapHorizontal,
      home_team: input.homeTeam,
      home_score: input.homeScore,
      away_team: input.awayTeam,
      away_score: input.awayScore,
      match_minute: input.matchMinute,
      venue: input.venue,
      competition: input.competition ?? '',
      splash_title: input.splashTitle ?? null,
      header_right_title: input.headerRightTitle ?? null,
      header_right_sub: input.headerRightSub ?? null,
      poster_venue: input.posterVenue ?? null,
      seo_title: input.seoTitle ?? null,
      seo_description: input.seoDescription ?? null,
      sectors_json: JSON.stringify(
        input.sectors.length ? input.sectors : DEFAULT_MATCH_SECTORS
      ),
      text_overrides_json: JSON.stringify(input.textOverrides ?? {})
    })
    .returning()

  if (!inserted) {
    throw createError({ statusCode: 500, statusMessage: 'Falha ao criar jogo.' })
  }

  return mapMatchRecord(inserted)
}

export async function updateMatchConfig(
  id: string,
  input: Partial<UpsertMatchRequest>
): Promise<MatchConfig | null> {
  const db = getDb()
  if (!db) {
    return updateLocalMatch(id, input)
  }

  const [current] = await db.select().from(matches).where(eq(matches.id, id)).limit(1)
  if (!current) return null

  if (input.slug && input.slug !== current.slug) {
    const [conflict] = await db
      .select({ id: matches.id })
      .from(matches)
      .where(and(eq(matches.slug, input.slug), ne(matches.id, id)))
      .limit(1)
    if (conflict) {
      throw createError({ statusCode: 409, statusMessage: 'Já existe um jogo com este slug.' })
    }
  }

  if (input.isFeatured) {
    await db.update(matches).set({ is_featured: false }).where(ne(matches.id, id))
  }

  const patchValues: Record<string, unknown> = { updated_at: new Date() }
  if (input.slug !== undefined) patchValues.slug = input.slug
  if (input.title !== undefined) patchValues.title = input.title
  if (input.matchDate !== undefined) {
    patchValues.match_date = input.matchDate ? new Date(input.matchDate) : null
  }
  if (input.isPublished !== undefined) patchValues.is_published = input.isPublished
  if (input.isFeatured !== undefined) patchValues.is_featured = input.isFeatured
  if (input.tilesBaseUrl !== undefined) {
    patchValues.tiles_base_url = input.tilesBaseUrl.replace(/\/+$/, '')
  }
  if (input.previewImageUrl !== undefined) patchValues.preview_image_url = input.previewImageUrl
  if (input.imageWidth !== undefined) patchValues.image_width = input.imageWidth
  if (input.imageHeight !== undefined) patchValues.image_height = input.imageHeight
  if (input.tileSize !== undefined) patchValues.tile_size = input.tileSize
  if (input.wrapHorizontal !== undefined) patchValues.wrap_horizontal = input.wrapHorizontal
  if (input.homeTeam !== undefined) patchValues.home_team = input.homeTeam
  if (input.homeScore !== undefined) patchValues.home_score = input.homeScore
  if (input.awayTeam !== undefined) patchValues.away_team = input.awayTeam
  if (input.awayScore !== undefined) patchValues.away_score = input.awayScore
  if (input.matchMinute !== undefined) patchValues.match_minute = input.matchMinute
  if (input.venue !== undefined) patchValues.venue = input.venue
  if (input.competition !== undefined) patchValues.competition = input.competition
  if (input.splashTitle !== undefined) patchValues.splash_title = input.splashTitle
  if (input.headerRightTitle !== undefined) patchValues.header_right_title = input.headerRightTitle
  if (input.headerRightSub !== undefined) patchValues.header_right_sub = input.headerRightSub
  if (input.posterVenue !== undefined) patchValues.poster_venue = input.posterVenue
  if (input.seoTitle !== undefined) patchValues.seo_title = input.seoTitle
  if (input.seoDescription !== undefined) patchValues.seo_description = input.seoDescription
  if (input.sectors !== undefined) patchValues.sectors_json = JSON.stringify(input.sectors)
  if (input.textOverrides !== undefined) {
    patchValues.text_overrides_json = JSON.stringify(input.textOverrides)
  }

  const [updated] = await db.update(matches).set(patchValues).where(eq(matches.id, id)).returning()
  return updated ? mapMatchRecord(updated) : null
}

export async function deleteMatchConfig(
  id: string
): Promise<{ deleted: boolean; reason?: string }> {
  const db = getDb()
  if (!db) {
    return deleteLocalMatch(id)
  }

  const totalRows = await db.select({ value: count() }).from(matches)
  const total = Number(totalRows[0]?.value ?? 0)
  if (total <= 1) {
    return { deleted: false, reason: 'Não é possível excluir o único jogo cadastrado.' }
  }

  const deleted = await db.delete(matches).where(eq(matches.id, id)).returning({ id: matches.id })
  if (!deleted.length) {
    return { deleted: false, reason: 'Jogo não encontrado.' }
  }
  return { deleted: true }
}

export function getDataSource(): 'database' | 'local' {
  return isDatabaseConfigured() ? 'database' : 'local'
}
