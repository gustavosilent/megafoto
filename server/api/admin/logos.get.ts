import { resolve } from 'node:path'
import { scanPublicLogos } from '~/shared/scanPublicLogos'
import type { PublicLogoItem } from '~/types/megafoto'
import { requireAdmin } from '../../utils/adminAuth'

export default defineEventHandler((event) => {
  requireAdmin(event)

  const config = useRuntimeConfig(event)
  const seed = Array.isArray(config.publicLogos) ? (config.publicLogos as PublicLogoItem[]) : []

  const logos = scanPublicLogos(
    [resolve(process.cwd(), 'public'), resolve(process.cwd(), '.output/public')],
    seed
  )

  return { logos }
})
