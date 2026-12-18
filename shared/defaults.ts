import type {
  MatchConfig,
  MatchSector,
  PlatformDictionary,
  ResolvedMatchTexts,
  SponsorSlot
} from '~/types/megafoto'

export const EMPTY_SPONSOR_SLOT: SponsorSlot = { text: '', image: '', link: '' }

export const RESERVED_SLUGS = new Set([
  'admin',
  'api',
  'tiles',
  '_nuxt',
  '__nuxt_error',
  'favicon.ico',
  'robots.txt',
  'sitemap.xml'
])

export const DEFAULT_PLATFORM_DICTIONARY: PlatformDictionary = {
  siteTitle: 'GREMIO360',
  siteDescription:
    'Visualizador gigapixel interativo de arquibancada. Encontre-se na foto, marque sua presença e gere seu pôster compartilhável.',
  splashTitle: 'GREMIO360',
  headerBrand: 'GREMIO360',
  sponsor1: { text: '', image: '', link: '' },
  sponsor2: { text: '', image: '', link: '' },
  headerRightSub: 'TRANSMISSÃO OFICIAL',
  posterBrand: 'GREMIO360',
  adminBrand: 'GREMIO360',
  liveBadge: 'AO VIVO',
  matchVisitorsLabel: 'VISITAS JOGO',
  globalVisitorsLabel: 'VISITAS GLOBAIS',
  matchTagsLabel: 'TAGS JOGO',
  globalTagsLabel: 'TAGS GLOBAIS',
  cameraZoomLabel: 'CÂMERA',
  cameraCoordLabel: 'COORD.',
  newTagEyebrow: 'NOVA MARCAÇÃO',
  newTagTitle: 'EU ESTAVA AQUI',
  newTagSubmit: 'MARCAR PRESENÇA',
  shareButtonLabel: 'COMPARTILHAR VISÃO',
  ownerBadgeLabel: 'SUA MARCAÇÃO',
  onePinNotice:
    'Apenas 1 marcação por sessão nesta foto. Edite ou exclua seu pin dourado para mudar de lugar.',
  posterZoomLabel: 'ZOOM APROXIMADO',
  posterDownloadLabel: 'BAIXAR POSTER PNG',
  posterShareLabel: 'COMPARTILHAR',
  matchesArchiveLabel: 'OUTROS JOGOS'
}

export const DEFAULT_MATCH_SECTORS: MatchSector[] = [
  { id: 'norte', label: 'SETOR NORTE', shortLabel: 'NORTE', x: 0.15, y: 0.31, zoom: 2.6 },
  { id: 'leste', label: 'SETOR LESTE', shortLabel: 'LESTE', x: 0.3, y: 0.2, zoom: 2.6 },
  { id: 'central', label: 'SETOR CENTRAL', shortLabel: 'CENTRAL', x: 0.5, y: 0.25, zoom: 2.2 },
  { id: 'sul', label: 'SETOR SUL', shortLabel: 'SUL', x: 0.7, y: 0.31, zoom: 2.6 },
  { id: 'oeste', label: 'SETOR OESTE', shortLabel: 'OESTE', x: 0.94, y: 0.45, zoom: 2.6 }
]

export function normalizeSlug(input: string): string {
  return input
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/-{2,}/g, '-')
    .replace(/^-+|-+$/g, '')
}

export function isValidMatchSlug(slug: string): boolean {
  if (!slug || slug.length < 2 || slug.length > 80) return false
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) return false
  return !RESERVED_SLUGS.has(slug)
}

function normalizeSponsorSlot(input?: Partial<SponsorSlot> | null, fallback?: SponsorSlot): SponsorSlot {
  return {
    text: typeof input?.text === 'string' ? input.text.trim() : (fallback?.text ?? ''),
    image: typeof input?.image === 'string' ? input.image.trim() : (fallback?.image ?? ''),
    link: typeof input?.link === 'string' ? input.link.trim() : (fallback?.link ?? '')
  }
}

function brand(value: string) {
  return /^mega(?:foto|photo)$/i.test(value.trim()) ? 'GREMIO360' : value
}

export function sanitizePlatformDictionary(
  raw?: (Partial<PlatformDictionary> & { headerSub?: unknown }) | null,
  legacy?: Partial<Record<string, string>>
): PlatformDictionary {
  const fromLegacy: Partial<PlatformDictionary> = {
    ...(legacy?.splashTitle ? { splashTitle: legacy.splashTitle } : {}),
    ...(legacy?.headerBrand ? { headerBrand: legacy.headerBrand } : {}),
    ...(legacy?.headerRightSub ? { headerRightSub: legacy.headerRightSub } : {}),
    ...(legacy?.posterBrand ? { posterBrand: legacy.posterBrand } : {})
  }

  const candidate = { ...DEFAULT_PLATFORM_DICTIONARY, ...fromLegacy, ...(raw ?? {}) }

  return {
    siteTitle: brand(String(candidate.siteTitle ?? DEFAULT_PLATFORM_DICTIONARY.siteTitle)),
    siteDescription: String(candidate.siteDescription ?? DEFAULT_PLATFORM_DICTIONARY.siteDescription),
    splashTitle: brand(String(candidate.splashTitle ?? DEFAULT_PLATFORM_DICTIONARY.splashTitle)),
    headerBrand: brand(String(candidate.headerBrand ?? DEFAULT_PLATFORM_DICTIONARY.headerBrand)),
    sponsor1: normalizeSponsorSlot(raw?.sponsor1, DEFAULT_PLATFORM_DICTIONARY.sponsor1),
    sponsor2: normalizeSponsorSlot(raw?.sponsor2, DEFAULT_PLATFORM_DICTIONARY.sponsor2),
    headerRightSub: String(candidate.headerRightSub ?? DEFAULT_PLATFORM_DICTIONARY.headerRightSub),
    posterBrand: brand(String(candidate.posterBrand ?? DEFAULT_PLATFORM_DICTIONARY.posterBrand)),
    adminBrand: brand(String(candidate.adminBrand ?? DEFAULT_PLATFORM_DICTIONARY.adminBrand)),
    liveBadge: String(candidate.liveBadge ?? DEFAULT_PLATFORM_DICTIONARY.liveBadge),
    matchVisitorsLabel: String(
      candidate.matchVisitorsLabel ?? DEFAULT_PLATFORM_DICTIONARY.matchVisitorsLabel
    ),
    globalVisitorsLabel: String(
      candidate.globalVisitorsLabel ?? DEFAULT_PLATFORM_DICTIONARY.globalVisitorsLabel
    ),
    matchTagsLabel: String(candidate.matchTagsLabel ?? DEFAULT_PLATFORM_DICTIONARY.matchTagsLabel),
    globalTagsLabel: String(candidate.globalTagsLabel ?? DEFAULT_PLATFORM_DICTIONARY.globalTagsLabel),
    cameraZoomLabel: String(candidate.cameraZoomLabel ?? DEFAULT_PLATFORM_DICTIONARY.cameraZoomLabel),
    cameraCoordLabel: String(
      candidate.cameraCoordLabel ?? DEFAULT_PLATFORM_DICTIONARY.cameraCoordLabel
    ),
    newTagEyebrow: String(candidate.newTagEyebrow ?? DEFAULT_PLATFORM_DICTIONARY.newTagEyebrow),
    newTagTitle: String(candidate.newTagTitle ?? DEFAULT_PLATFORM_DICTIONARY.newTagTitle),
    newTagSubmit: String(candidate.newTagSubmit ?? DEFAULT_PLATFORM_DICTIONARY.newTagSubmit),
    shareButtonLabel: String(
      candidate.shareButtonLabel ?? DEFAULT_PLATFORM_DICTIONARY.shareButtonLabel
    ),
    ownerBadgeLabel: String(
      candidate.ownerBadgeLabel ?? DEFAULT_PLATFORM_DICTIONARY.ownerBadgeLabel
    ),
    onePinNotice: String(candidate.onePinNotice ?? DEFAULT_PLATFORM_DICTIONARY.onePinNotice),
    posterZoomLabel: String(
      candidate.posterZoomLabel ?? DEFAULT_PLATFORM_DICTIONARY.posterZoomLabel
    ),
    posterDownloadLabel: String(
      candidate.posterDownloadLabel ?? DEFAULT_PLATFORM_DICTIONARY.posterDownloadLabel
    ),
    posterShareLabel: String(
      candidate.posterShareLabel ?? DEFAULT_PLATFORM_DICTIONARY.posterShareLabel
    ),
    matchesArchiveLabel: String(
      candidate.matchesArchiveLabel ?? DEFAULT_PLATFORM_DICTIONARY.matchesArchiveLabel
    )
  }
}

export function isSafeMediaUrl(url: string): boolean {
  const trimmed = url.trim()
  if (!trimmed) return false
  if (trimmed.startsWith('/')) {
    return !trimmed.startsWith('//')
  }
  try {
    const parsed = new URL(trimmed)
    return parsed.protocol === 'https:' || parsed.protocol === 'http:'
  } catch {
    return false
  }
}

export function isSafeLinkUrl(url: string): boolean {
  return isSafeMediaUrl(url)
}

function mergeSponsorSlot(
  base: SponsorSlot,
  override?: Partial<SponsorSlot> | null,
  matchOverride?: Partial<SponsorSlot> | null
): SponsorSlot {
  return {
    text: String(matchOverride?.text ?? override?.text ?? base.text ?? ''),
    image: String(matchOverride?.image ?? override?.image ?? base.image ?? ''),
    link: String(matchOverride?.link ?? override?.link ?? base.link ?? '')
  }
}

export function resolveMatchTexts(
  dictionary: PlatformDictionary,
  match: MatchConfig
): ResolvedMatchTexts {
  const matchOverrides = match.textOverrides ?? {}
  const merged: PlatformDictionary = {
    ...DEFAULT_PLATFORM_DICTIONARY,
    ...dictionary,
    ...matchOverrides,
    sponsor1: mergeSponsorSlot(
      DEFAULT_PLATFORM_DICTIONARY.sponsor1,
      dictionary.sponsor1,
      matchOverrides.sponsor1
    ),
    sponsor2: mergeSponsorSlot(
      DEFAULT_PLATFORM_DICTIONARY.sponsor2,
      dictionary.sponsor2,
      matchOverrides.sponsor2
    )
  }

  for (const key of ['headerBrand', 'siteTitle', 'posterBrand', 'adminBrand'] as const) {
    merged[key] = brand(merged[key])
  }
  const venue = match.venue || merged.headerBrand
  const headerRightTitle = match.headerRightTitle?.trim() || venue
  const headerRightSub =
    match.headerRightSub?.trim() || match.competition?.trim() || merged.headerRightSub
  const posterVenue = match.posterVenue?.trim() || venue
  const splashTitle = brand(match.splashTitle?.trim() || merged.splashTitle)
  const defaultSeoTitle = `${match.title} — ${merged.siteTitle}`
  const defaultSeoDescription = `${match.homeTeam} ${match.homeScore} × ${match.awayScore} ${match.awayTeam} (${venue}). ${merged.siteDescription}`

  return {
    ...merged,
    splashTitle,
    headerRightTitle,
    headerRightSub,
    homeTeam: match.homeTeam,
    homeScore: match.homeScore,
    awayTeam: match.awayTeam,
    awayScore: match.awayScore,
    matchMinute: match.matchMinute,
    venue,
    competition: match.competition || '',
    posterVenue,
    seoTitle: match.seoTitle?.trim() || defaultSeoTitle,
    seoDescription: match.seoDescription?.trim() || defaultSeoDescription
  }
}
