import { claimInvitation } from '../../utils/invitations'
import { and, eq, or } from 'drizzle-orm'
import { tags } from '../../database/schema'
import { getDb, isDatabaseConfigured } from '../../utils/db'
import { addLocalTag, findLocalTagByMatchAndOwner } from '../../utils/localStore'
import { getMatchById } from '../../utils/matchStore'
import { sanitizePlainText } from '../../utils/moderation'
import { getOrCreateOwnerToken } from '../../utils/ownerAuth'
import { resolveActivePassport } from '../../utils/passportAuth'
import { ensurePassportDisplayName } from '../../utils/passportStore'
import { assertRateLimit } from '../../utils/rateLimit'
import { findBlockedWord } from '../../utils/siteConfigStore'
import { createTagBodySchema } from '../../utils/validators'
import type { CreateTagApiResponse, FanTag } from '~/types/megafoto'

export default defineEventHandler(async (event): Promise<CreateTagApiResponse> => {
  assertRateLimit(event, { bucket: 'tag-create', limit: 15, windowMs: 5 * 60_000 })

  const rawBody = await readBody(event)
  const parsed = createTagBodySchema.safeParse(rawBody)

  if (!parsed.success) {
    throw createError({
      statusCode: 400,
      statusMessage: 'Validation Error',
      data: parsed.error.flatten()
    })
  }

  const match = await getMatchById(parsed.data.matchId)
  if (!match || !match.isPublished) {
    throw createError({ statusCode: 404, statusMessage: 'Jogo não encontrado ou não publicado.' })
  }

  const cleanName = sanitizePlainText(parsed.data.name)
  const cleanSector = sanitizePlainText(parsed.data.sector)
  const cleanComment = sanitizePlainText(parsed.data.comment)

  if (!cleanName || !cleanSector) {
    throw createError({ statusCode: 400, statusMessage: 'Validation Error' })
  }

  const blocked = await findBlockedWord(cleanName, cleanSector, cleanComment)
  if (blocked) {
    throw createError({
      statusCode: 422,
      statusMessage: 'Unprocessable Entity',
      message: 'Seu texto contém palavras não permitidas pela moderação.'
    })
  }

  const ownerToken = getOrCreateOwnerToken(event)
  const activePassport = await resolveActivePassport(event)
  if (parsed.data.invitation) {
    const result = await claimInvitation(
      parsed.data.invitation,
      ownerToken,
      {
        matchId: match.id, x: parsed.data.x, y: parsed.data.y,
        name: cleanName, sector: cleanSector, comment: cleanComment
      },
      activePassport ? { id: activePassport.id, keyDigest: activePassport.keyDigest } : null
    )
    if (activePassport && result.created) await ensurePassportDisplayName(activePassport, cleanName)
    setResponseStatus(event, result.created ? 201 : 200)
    return { tag: result.tag, source: getDb() ? 'database' : 'local', passportLinked: Boolean(activePassport) }
  }
  const db = getDb()

  if (db) {
    const ownerCheck = activePassport
      ? or(
        eq(tags.owner_token, ownerToken),
        eq(tags.passportId, activePassport.id),
        eq(tags.passport, activePassport.keyDigest)
      )
      : eq(tags.owner_token, ownerToken)
    const [existingOwn] = await db
      .select({ id: tags.id })
      .from(tags)
      .where(and(eq(tags.match_id, match.id), ownerCheck))
      .limit(1)

    if (existingOwn) {
      throw createError({
        statusCode: 409,
        statusMessage: 'Conflict',
        message:
          'Apenas 1 marcação é permitida por sessão nesta foto. Edite ou exclua seu pin dourado para mudar de lugar.',
        data: { existingTagId: existingOwn.id }
      })
    }

    const [inserted] = await db
      .insert(tags)
      .values({
        match_id: match.id,
        x: parsed.data.x,
        y: parsed.data.y,
        name: cleanName,
        sector: cleanSector,
        comment: cleanComment,
        owner_token: ownerToken,
        passportId: activePassport?.id ?? null,
        passport: activePassport?.keyDigest ?? null
      })
      .onConflictDoNothing()
      .returning()

    if (!inserted) {
      throw createError({ statusCode: 409, statusMessage: 'Conflict' })
    }

    if (activePassport) await ensurePassportDisplayName(activePassport, cleanName)

    const mapped: FanTag = {
      id: inserted.id,
      match_id: inserted.match_id,
      x: inserted.x,
      y: inserted.y,
      name: inserted.name,
      sector: inserted.sector,
      comment: inserted.comment,
      created_at:
        inserted.created_at instanceof Date
          ? inserted.created_at.toISOString()
          : String(inserted.created_at),
      is_owner: true
    }

    setResponseStatus(event, 201)
    return { tag: mapped, source: 'database', passportLinked: Boolean(activePassport) }
  }

  if (isDatabaseConfigured()) {
    throw createError({ statusCode: 503, statusMessage: 'Banco de dados indisponível.' })
  }

  const existingLocal = findLocalTagByMatchAndOwner(
    match.id,
    ownerToken,
    activePassport?.id ?? null,
    activePassport?.keyDigest ?? null
  )
  if (existingLocal) {
    throw createError({
      statusCode: 409,
      statusMessage: 'Conflict',
      message:
        'Apenas 1 marcação é permitida por sessão nesta foto. Edite ou exclua seu pin dourado para mudar de lugar.',
      data: { existingTagId: existingLocal.id }
    })
  }

  const created = addLocalTag(
    {
      matchId: match.id,
      x: parsed.data.x,
      y: parsed.data.y,
      name: cleanName,
      sector: cleanSector,
      comment: cleanComment
    },
    ownerToken,
    undefined,
    activePassport ? { id: activePassport.id, keyDigest: activePassport.keyDigest } : null
  )

  if (activePassport) await ensurePassportDisplayName(activePassport, cleanName)

  setResponseStatus(event, 201)
  return { tag: created, source: 'local', passportLinked: Boolean(activePassport) }
})
