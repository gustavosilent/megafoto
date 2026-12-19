import { z } from 'zod'
import { OWNER_COOKIE_NAME } from '../../utils/ownerAuth'
import { clearPassportCookies, requireActivePassport } from '../../utils/passportAuth'
import { deactivatePassportAccount } from '../../utils/passportStore'

const schema = z.object({
  confirmation: z.literal('DESATIVAR'),
  removePublicPins: z.boolean().default(false)
})

export default defineEventHandler(async (event) => {
  setHeader(event, 'Cache-Control', 'private, no-store')
  const activePassport = await requireActivePassport(event)
  const body = await readValidatedBody(event, schema.parse)

  await deactivatePassportAccount(activePassport, body.removePublicPins)
  clearPassportCookies(event)
  deleteCookie(event, OWNER_COOKIE_NAME, { path: '/' })

  return {
    ok: true,
    deactivated: true,
    removedPublicPins: body.removePublicPins
  }
})
