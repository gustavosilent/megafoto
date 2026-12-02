import { z } from 'zod'
import { requireAdmin } from '../../utils/adminAuth'
import { updateSiteConfig } from '../../utils/siteConfigStore'

const adminConfigSchema = z.object({
  texts: z
    .object({
      splashTitle: z.string().trim().min(1).max(40).optional(),
      headerBrand: z.string().trim().min(1).max(40).optional(),
      headerSub: z.string().trim().min(1).max(60).optional(),
      headerRightTitle: z.string().trim().min(1).max(40).optional(),
      headerRightSub: z.string().trim().min(1).max(40).optional(),
      homeTeam: z.string().trim().min(1).max(10).optional(),
      homeScore: z.string().trim().min(1).max(4).optional(),
      awayTeam: z.string().trim().min(1).max(10).optional(),
      awayScore: z.string().trim().min(1).max(4).optional(),
      matchMinute: z.string().trim().min(1).max(10).optional(),
      posterBrand: z.string().trim().min(1).max(60).optional(),
      posterVenue: z.string().trim().min(1).max(60).optional()
    })
    .optional(),
  blockedWords: z.array(z.string().trim().max(60)).max(500).optional()
})

export default defineEventHandler(async (event) => {
  requireAdmin(event)

  const body = await readBody(event)
  const parsed = adminConfigSchema.safeParse(body)
  if (!parsed.success) {
    throw createError({
      statusCode: 400,
      statusMessage: 'Dados de configuração inválidos.',
      data: parsed.error.flatten()
    })
  }

  const updated = updateSiteConfig({
    texts: parsed.data.texts,
    blockedWords: parsed.data.blockedWords
  })

  return updated
})
