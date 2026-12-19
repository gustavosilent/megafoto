import { z } from 'zod'
import { hitTarget, panoramaRevision, playableChallenges } from '~/shared/navigation'
import { challengeBadges } from '../database/schema'
import { getDb } from '../utils/db'
import { localStories } from '../utils/localStore'
import { getMatchById } from '../utils/matchStore'
import { getOrCreateOwnerToken } from '../utils/ownerAuth'
import { resolveActivePassport } from '../utils/passportAuth'
import { digest } from '../utils/invitations'
import { assertRateLimit } from '../utils/rateLimit'

const schema = z.object({
  matchId: z.string().uuid(), challengeId: z.string().min(1).max(64),
  revision: z.string().min(1).max(550), x: z.number().min(0).max(1), y: z.number().min(0)
}).strict()

export default defineEventHandler(async event => {
  setHeader(event, 'Cache-Control', 'private, no-store')
  assertRateLimit(event, { bucket: 'challenge', limit: 60, windowMs: 300000 })
  const { matchId, challengeId, revision, x, y } = await readValidatedBody(event, schema.parse)
  const match = await getMatchById(matchId)
  if (!match?.isPublished || revision !== panoramaRevision(match)) throw createError({ statusCode: 404 })
  const target = playableChallenges(match.sectors, revision).find(t => t.id === challengeId)
  if (!target) throw createError({ statusCode: 404 })
  if (y > match.imageHeight / match.imageWidth || !hitTarget(target, x, y, revision)) return { hit: false }
  const activePassport = await resolveActivePassport(event)
  const owner = digest(match.id + ':' + getOrCreateOwnerToken(event))
  const badge = { matchId: match.id, revision, challengeId, owner, passportId: activePassport?.id ?? null }
  const db = getDb()
  if (db) {
    await db.insert(challengeBadges).values(badge).onConflictDoNothing()
  } else {
    const store = localStories()
    const exists = store.badges.some(b =>
      b.matchId === match.id &&
      b.revision === revision &&
      b.challengeId === challengeId &&
      (b.owner === owner || Boolean(activePassport && b.passportId === activePassport.id))
    )
    if (!exists) {
      store.badges.push(badge)
      store.save()
    }
  }
  return { hit: true, passportLinked: Boolean(activePassport) }
})
