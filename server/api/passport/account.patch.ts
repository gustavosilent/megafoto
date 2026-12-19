import { z } from 'zod'
import { sanitizePlainText } from '../../utils/moderation'
import { requireActivePassport } from '../../utils/passportAuth'
import { updatePassportDisplayName } from '../../utils/passportStore'
import { findBlockedWord } from '../../utils/siteConfigStore'

const schema = z.object({
  displayName: z.string().max(80),
  autoFillName: z.boolean().optional()
})

export default defineEventHandler(async (event) => {
  setHeader(event, 'Cache-Control', 'private, no-store')
  const activePassport = await requireActivePassport(event)
  const body = await readValidatedBody(event, schema.parse)
  const cleanName = sanitizePlainText(body.displayName)
  if (cleanName) {
    const blocked = await findBlockedWord(cleanName)
    if (blocked) {
      throw createError({
        statusCode: 422,
        message: 'Este nome contém palavras não permitidas pela moderação.'
      })
    }
  }
  const updated = await updatePassportDisplayName(activePassport.id, cleanName, body.autoFillName)
  return {
    ok: true,
    displayName: updated.displayName,
    autoFillName: updated.autoFillName
  }
})
