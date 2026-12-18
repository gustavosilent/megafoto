import { publicMatch } from '~/shared/navigation'
import { resolveMatchTexts } from '~/shared/defaults'
import {
  getDataSource,
  getLatestPublishedMatch,
  getPlatformStats,
  listMatchSummaries
} from '../../utils/matchStore'
import { getSiteConfig } from '../../utils/siteConfigStore'
import type { MatchPayloadResponse } from '~/types/megafoto'

export default defineEventHandler(async (): Promise<MatchPayloadResponse> => {
  const [match, siteCfg, matches] = await Promise.all([
    getLatestPublishedMatch(),
    getSiteConfig(),
    listMatchSummaries({ publishedOnly: true })
  ])

  if (!match) {
    throw createError({
      statusCode: 404,
      statusMessage: 'Nenhum jogo publicado encontrado.'
    })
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
