import { z } from 'zod'
import {
  getDataSource,
  getLatestPublishedMatch,
  getMatchById,
  getMatchBySlug,
  getPlatformStats,
  recordMatchVisit
} from '../../utils/matchStore'
import { assertRateLimit } from '../../utils/rateLimit'
import type { VisitStatsApiResponse } from '~/types/megafoto'

const visitBodySchema = z
  .object({
    matchId: z.string().uuid().optional(),
    slug: z.string().trim().max(80).optional()
  })
  .optional()

const VISIT_DEDUP_SECONDS = 60 * 30 // 30 minutos por jogo por visitante

export default defineEventHandler(async (event): Promise<VisitStatsApiResponse> => {
  assertRateLimit(event, { bucket: 'visit', limit: 60, windowMs: 60_000 })

  const rawBody = await readBody(event).catch(() => ({}))
  const parsed = visitBodySchema.safeParse(rawBody)
  const payload = parsed.success ? parsed.data : undefined

  let match = payload?.matchId ? await getMatchById(payload.matchId) : null
  if (!match && payload?.slug) {
    match = await getMatchBySlug(payload.slug)
  }
  if (!match) {
    match = await getLatestPublishedMatch()
  }

  if (!match) {
    throw createError({ statusCode: 404, statusMessage: 'Jogo não encontrado.' })
  }

  const dedupCookieName = `mf_v_${match.id.slice(0, 8)}`
  const alreadyVisited = Boolean(getCookie(event, dedupCookieName))

  if (alreadyVisited) {
    const stats = await getPlatformStats(match.id)
    return { stats, counted: false, source: getDataSource() }
  }

  const stats = await recordMatchVisit(match.id)
  setCookie(event, dedupCookieName, '1', {
    httpOnly: true,
    sameSite: 'lax',
    path: '/',
    maxAge: VISIT_DEDUP_SECONDS,
    secure: process.env.NODE_ENV === 'production' && getRequestProtocol(event) === 'https'
  })

  return { stats, counted: true, source: getDataSource() }
})
