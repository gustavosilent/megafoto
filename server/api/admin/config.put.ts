import { z } from 'zod'
import { requireAdmin } from '../../utils/adminAuth'
import { updateSiteConfig } from '../../utils/siteConfigStore'
import { dictionaryPatchSchema } from '../../utils/validators'

const adminConfigSchema = z.object({
  dictionary: dictionaryPatchSchema.optional(),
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

  return await updateSiteConfig({
    dictionary: parsed.data.dictionary,
    blockedWords: parsed.data.blockedWords
  })
})
