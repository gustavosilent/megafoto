import { createHash } from 'node:crypto'
import { and, eq, sql } from 'drizzle-orm'
import { invitations, tags } from '../database/schema'
import { getDb } from './db'
import { addLocalTag, findLocalTagByMatchAndOwner, localInvitations } from './localStore'
import type { CreateFanTagRequest } from '~/types/megafoto'

export function digest(value: string) {
  return createHash('sha256').update(value).digest('hex')
}

export async function claimInvitation(
  token: string,
  owner: string,
  data: CreateFanTagRequest,
  activePassport: { id: string; keyDigest: string } | null = null
) {
  const db = getDb()
  const hash = digest(token)
  const now = Math.floor(Date.now() / 1000)
  const conflict = createError({ statusCode: 409, message: 'Não foi possível confirmar. O convite pode ter expirado, já ter sido usado ou tu já tem uma marcação neste jogo.' })
  if (!db) {
    const row = localInvitations().rows.find(i => i.digest === hash && i.matchId === data.matchId)
    if (!row || row.sender === digest(owner)) throw conflict
    const existing = findLocalTagByMatchAndOwner(data.matchId, owner, activePassport?.id ?? null, activePassport?.keyDigest ?? null)
    if (existing && row.tagId === existing.id) return { tag: existing, created: false }
    if (existing || row.state !== 'pending' || row.expires <= now) throw conflict
    return { tag: addLocalTag(data, owner, row, activePassport), created: true }
  }

  // Neon HTTP executes this claim and insertion in one statement under a row lock.
  const result = await db.execute(sql`
    WITH eligible AS (
      SELECT match_id FROM invitations
      WHERE digest = ${hash} AND match_id = ${data.matchId} AND sender <> ${digest(owner)}
        AND state = 'pending' AND expires > ${now} FOR UPDATE
    ), created AS (
      INSERT INTO tags (match_id, owner_token, name, sector, comment, x, y)
      SELECT match_id, ${owner}, ${data.name}, ${data.sector}, ${data.comment}, ${data.x}, ${data.y}
      FROM eligible ON CONFLICT DO NOTHING RETURNING id
    )
    UPDATE invitations SET state = 'claimed', tag_id = created.id
    FROM created WHERE digest = ${hash} RETURNING created.id
  `)
  const [record] = await db.select({ tag: tags }).from(invitations)
    .innerJoin(tags, eq(tags.id, invitations.tagId))
    .where(and(eq(invitations.digest, hash), eq(tags.owner_token, owner), eq(tags.match_id, data.matchId)))
  if (!record) throw conflict
  const t = record.tag
  if (result.rows.length > 0 && activePassport && !t.passportId) {
    await db
      .update(tags)
      .set({ passportId: activePassport.id, passport: activePassport.keyDigest })
      .where(eq(tags.id, t.id))
  }
  return { created: result.rows.length > 0, tag: {
    id: t.id, match_id: t.match_id, name: t.name, comment: t.comment, sector: t.sector,
    x: t.x, y: t.y, created_at: t.created_at.toISOString(), is_owner: true
  } }
}
