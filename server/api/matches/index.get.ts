import { listMatchSummaries } from '../../utils/matchStore'
import type { MatchSummary } from '~/types/megafoto'

export default defineEventHandler(async (): Promise<{ matches: MatchSummary[] }> => {
  const matches = await listMatchSummaries({ publishedOnly: true })
  return { matches }
})
