import { and, count, eq, inArray, sql } from 'drizzle-orm'
import { z } from 'zod'
import { panoramaRevision, playableChallenges } from '~/shared/navigation'
import { challengeBadges, reactions, tags } from '../database/schema'
import { getDb } from '../utils/db'
import { localStories } from '../utils/localStore'
import { getMatchById } from '../utils/matchStore'
import { getOwnerToken } from '../utils/ownerAuth'
import { digest } from '../utils/invitations'

const query = z.object({ matchId: z.string().uuid() })

export default defineEventHandler(async event => {
  setHeader(event, 'Cache-Control', 'private, no-store')
  const { matchId } = await getValidatedQuery(event, query.parse)
  const match = await getMatchById(matchId)
  if (!match?.isPublished) throw createError({ statusCode: 404 })
  const revision = panoramaRevision(match)
  const available = new Set(playableChallenges(match.sectors, revision).map(t => t.id))
  const token = getOwnerToken(event)
  const mine = token ? digest(match.id + ':' + token) : null
  const hearts: Record<string, { count: number, liked: boolean }> = {}
  const badges: Record<string, string[]> = {}
  const earned: string[] = []
  function add(id: string | null, owner: string, challenge: string) {
    if (!available.has(challenge)) return
    if (owner === mine) earned.push(challenge)
    if (id) (badges[id] ??= []).push(challenge)
  }
  const db = getDb()
  if (db) {
    const rows = await db.select({
      id: tags.id, total: count(reactions.tagId),
      liked: token ? sql<boolean>`coalesce(bool_or(${reactions.actor} = encode(sha256(convert_to(${tags.id}::text || ${token}, 'UTF8')), 'hex')), false)` : sql<boolean>`false`
    }).from(tags).leftJoin(reactions, eq(tags.id, reactions.tagId))
      .where(and(eq(tags.match_id, match.id), eq(tags.reported, false), inArray(tags.story, ['Viagem','Família','Torcida'])))
      .groupBy(tags.id)
    for (const row of rows) hearts[row.id] = { count: row.total, liked: row.liked }
    if (available.size) {
      const winners = await db.select({ id: tags.id, owner: challengeBadges.owner, challenge: challengeBadges.challengeId })
        .from(challengeBadges).leftJoin(tags, and(eq(tags.match_id, challengeBadges.matchId),
          sql`${challengeBadges.owner} = encode(sha256(convert_to(${tags.match_id}::text || ':' || ${tags.owner_token}, 'UTF8')), 'hex')`))
        .where(and(eq(challengeBadges.matchId, match.id), eq(challengeBadges.revision, revision)))
      for (const row of winners) add(row.id, row.owner, row.challenge)
    }
  } else {
    const store = localStories()
    const owners = new Map<string, string>()
    for (const tag of store.rows) {
      if (tag.match_id !== match.id) continue
      if (tag.owner_token) owners.set(digest(match.id + ':' + tag.owner_token), tag.id)
      if (!tag.reported && tag.story && ['Viagem', 'Família', 'Torcida'].includes(tag.story)) {
        const actors = tag.reactions ?? []
        hearts[tag.id] = { count: actors.length, liked: !!token && actors.includes(digest(tag.id + token)) }
      }
    }
    for (const b of store.badges) {
      if (b.matchId === match.id && b.revision === revision) add(owners.get(b.owner) ?? null, b.owner, b.challengeId)
    }
  }
  return { hearts, badges, earned }
})
