import { getSiteConfig } from '../utils/siteConfigStore'
import type { SiteTextsConfig } from '~/types/megafoto'

export default defineEventHandler((): { texts: SiteTextsConfig } => {
  const { texts } = getSiteConfig()
  return { texts }
})
