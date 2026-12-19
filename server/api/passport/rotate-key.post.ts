import { requireActivePassport, setPassportKeyCookie } from '../../utils/passportAuth'
import { rotatePassportKey } from '../../utils/passportStore'
import { assertRateLimit } from '../../utils/rateLimit'

export default defineEventHandler(async (event) => {
  setHeader(event, 'Cache-Control', 'private, no-store')
  assertRateLimit(event, { bucket: 'passport-rotate', limit: 10, windowMs: 300000 })
  const activePassport = await requireActivePassport(event)
  const newKey = await rotatePassportKey(activePassport.id)
  setPassportKeyCookie(event, newKey)
  return {
    ok: true,
    code: newKey
  }
})
