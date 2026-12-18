import type { Challenge, MatchConfig, MatchSector, ProjectedMarker } from '~/types/megafoto'

export function panoramaRevision(m: Pick<MatchConfig, 'tilesBaseUrl' | 'imageWidth' | 'imageHeight'>) {
  return [m.tilesBaseUrl.split(/[?#]/)[0], m.imageWidth, m.imageHeight].join('|')
}

export function hitTarget(r: NonNullable<MatchSector['region']>, x: number, y: number, revision: string) {
  return r.revision === revision && y >= r.top && y <= r.bottom &&
    (r.left > r.right ? x >= r.left || x <= r.right : x >= r.left && x <= r.right)
}

export function sectorAt(sectors: readonly MatchSector[], x: number, y: number, revision: string) {
  const found = sectors.filter(({ region: r }) => r && hitTarget(r, x, y, revision))
  return found.length === 1 ? found[0]!.label : ''
}

export function cluster(markers: readonly ProjectedMarker[], zoom: number) {
  const cells = new Map<string, { marker: ProjectedMarker, count: number }>()
  const groups = []
  for (const marker of markers) {
    const key = Math.floor(marker.xPx / 48) + ':' + Math.floor(marker.yPx / 48)
    const group = cells.get(key)
    if (zoom < 7 && group && !marker.tag.is_owner) {
      group.count++
    } else {
      const item = { marker, count: 1 }
      groups.push(item)
      if (!marker.tag.is_owner) cells.set(key, item)
    }
  }
  return groups
}

export function playableChallenges(sectors: readonly MatchSector[], revision: string) {
  const unique = new Map<string, Challenge>()
  for (const sector of sectors) {
    for (const t of [sector.challenge, ...(sector.challenges ?? [])]) {
      if (t && t.published !== false && t.revision === revision && !unique.has(t.id)) unique.set(t.id, t)
    }
  }
  return [...unique.values()]
}

// Keep the first published target readable by single-challenge clients.
export function publicMatch(match: MatchConfig): MatchConfig {
  const [first, ...others] = playableChallenges(match.sectors, panoramaRevision(match))
  return { ...match, sectors: match.sectors.map((s, index) => ({
    ...s, challenge: index === 0 ? first : undefined, challenges: index === 0 ? others : undefined
  })) }
}
