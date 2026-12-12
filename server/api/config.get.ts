import { getSiteConfig } from '../utils/siteConfigStore'
import type { PlatformDictionary } from '~/types/megafoto'

export default defineEventHandler(async (): Promise<{ dictionary: PlatformDictionary }> => {
  const { dictionary } = await getSiteConfig()
  return { dictionary }
})
