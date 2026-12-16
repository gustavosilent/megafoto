import type { MatchSector, SponsorSlot } from '~/types/megafoto'

/**
 * Infers the nearest stadium sector label for a given normalized horizontal coordinate `x`.
 * Respects wrap-around distance when the panorama wraps horizontally.
 */
export function inferSectorForPoint(
  x: number,
  sectors: readonly MatchSector[],
  wrapHorizontal = true
): MatchSector | null {
  if (!sectors.length) return null
  let best = sectors[0]!
  let bestDist = Infinity

  for (const sector of sectors) {
    let dx = Math.abs(sector.x - x)
    if (wrapHorizontal) {
      dx = Math.min(dx, 1 - dx)
    }
    if (dx < bestDist) {
      bestDist = dx
      best = sector
    }
  }
  return best
}

/**
 * Builds a shareable deep-link URL pointing directly to a specific fan tag.
 */
export function buildTagShareUrl(
  baseUrl: string,
  matchSlug: string | null | undefined,
  isFeatured: boolean | undefined,
  tagId: string
): string {
  const cleanBase = baseUrl.replace(/\/+$/, '')
  const path = !isFeatured && matchSlug ? `/${encodeURIComponent(matchSlug)}` : ''
  return `${cleanBase}${path}?tag=${encodeURIComponent(tagId)}`
}

/**
 * Strips protocol and trailing slashes for compact display on posters.
 */
export function formatDisplayDomain(url: string): string {
  return url
    .replace(/^https?:\/\//i, '')
    .replace(/^www\./i, '')
    .replace(/\/.*$/, '')
    .toUpperCase()
}

/**
 * Appends UTM attribution parameters to sponsor links without overwriting existing UTMs.
 */
export function appendSponsorUtm(
  rawUrl: string,
  matchSlug: string | null | undefined,
  slot: 'sponsor1' | 'sponsor2'
): string {
  const trimmed = rawUrl.trim()
  if (!trimmed || trimmed.startsWith('/')) return trimmed
  try {
    const parsed = new URL(trimmed)
    if (!parsed.searchParams.has('utm_source')) {
      parsed.searchParams.set('utm_source', 'megafoto')
    }
    if (!parsed.searchParams.has('utm_medium')) {
      parsed.searchParams.set('utm_medium', `header_${slot}`)
    }
    if (matchSlug && !parsed.searchParams.has('utm_campaign')) {
      parsed.searchParams.set('utm_campaign', matchSlug)
    }
    return parsed.toString()
  } catch {
    return trimmed
  }
}

/**
 * Derives a human-readable alt text from sponsor text or image filename.
 */
export function formatSponsorAlt(sponsor: SponsorSlot, index: number): string {
  if (sponsor.text.trim()) return sponsor.text.trim()
  if (sponsor.image.trim()) {
    const file = sponsor.image.split('/').pop()?.replace(/\.[^.]+$/, '') ?? ''
    const cleaned = file.replace(/[-_]+/g, ' ').trim()
    if (cleaned) {
      return cleaned.replace(/\b\w/g, (ch) => ch.toUpperCase())
    }
  }
  return `Patrocinador ${index + 1}`
}
