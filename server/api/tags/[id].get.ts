import { and, eq } from 'drizzle-orm'
import { matches, tags } from '../../database/schema'
import { getDb } from '../../utils/db'
import { queryLocalTags } from '../../utils/localStore'
import { getMatchById } from '../../utils/matchStore'
import { getOwnerToken } from '../../utils/ownerAuth'
import { isTagOwnedByCaller, resolveActivePassport } from '../../utils/passportAuth'
import { isValidUuid } from '../../utils/moderation'
import type { FanTag } from '~/types/megafoto'

export default defineEventHandler(async (event): Promise<{ tag: FanTag | null }> => {
  setHeader(event, 'Cache-Control', 'private, no-store')
  const id = getRouterParam(event, 'id') || ''
  if (!isValidUuid(id)) return { tag: null }
  const token = getOwnerToken(event)
  const activePassport = await resolveActivePassport(event)
  const db = getDb()
  if (!db) {
    const [tag] = queryLocalTags({ id }, token, activePassport?.id ?? null, activePassport?.keyDigest ?? null)
    return { tag: tag && (await getMatchById(tag.match_id))?.isPublished ? tag : null }
  }
  const [row] = await db.select({ tag: tags, slug: matches.slug }).from(tags)
    .innerJoin(matches, eq(tags.match_id, matches.id))
    .where(and(eq(tags.id, id), eq(matches.is_published, true))).limit(1)
  if (!row) return { tag: null }
  const t = row.tag
  const owned = isTagOwnedByCaller(t, token, activePassport)
  return { tag: {
    id: t.id, match_id: t.match_id, match_slug: row.slug, name: t.name, sector: t.sector,
    comment: t.comment, x: t.x, y: t.y, created_at: t.created_at.toISOString(),
    ...(owned ? { story: t.story } : {}),
    is_owner: owned
  } }
})
