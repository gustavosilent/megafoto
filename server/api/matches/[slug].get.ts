import { publicMatch } from '~/shared/navigation'
import { isValidMatchSlug, resolveMatchTexts } from '~/shared/defaults'
import {
  getDataSource,
  getMatchBySlug,
  getPlatformStats,
  listMatchSummaries
} from '../../utils/matchStore'
import { getSiteConfig } from '../../utils/siteConfigStore'
import type { MatchPayloadResponse } from '~/types/megafoto'

export default defineEventHandler(async (event): Promise<MatchPayloadResponse> => {
  const rawSlug = getRouterParam(event, 'slug')?.trim().toLowerCase() || ''
  if (!isValidMatchSlug(rawSlug)) {
    throw createError({ statusCode: 404, statusMessage: 'Jogo não encontrado.' })
  }

  const [match, siteCfg, matches] = await Promise.all([
    getMatchBySlug(rawSlug, { includeDrafts: false }),
    getSiteConfig(),
    listMatchSummaries({ publishedOnly: true })
  ])

  if (!match) {
    throw createError({ statusCode: 404, statusMessage: 'Jogo não encontrado.' })
  }

  const stats = await getPlatformStats(match.id)
  return {
    match: publicMatch(match),
    dictionary: siteCfg.dictionary,
    resolved: resolveMatchTexts(siteCfg.dictionary, match),
    stats,
    matches,
    source: getDataSource()
  }
})
