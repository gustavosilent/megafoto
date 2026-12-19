import { z } from 'zod'
import { getOwnerToken } from '../../utils/ownerAuth'
import { setPassportSessionCookie } from '../../utils/passportAuth'
import {
  consumePassportMagicLink,
  createPassportSession,
  mergeOwnerSessionIntoPassport
} from '../../utils/passportStore'
import { assertRateLimit } from '../../utils/rateLimit'

const schema = z.object({
  token: z.string().regex(/^[a-f0-9]{64}$/)
})

export default defineEventHandler(async (event) => {
  setHeader(event, 'Cache-Control', 'private, no-store')
  assertRateLimit(event, { bucket: 'passport-verify-magic', limit: 20, windowMs: 300000 })
  const { token } = await readValidatedBody(event, schema.parse)

  const consumed = await consumePassportMagicLink(token)
  const sessionToken = await createPassportSession(consumed.passport.id)
  setPassportSessionCookie(event, sessionToken)

  const owner = getOwnerToken(event)
  const mergeRes = owner
    ? await mergeOwnerSessionIntoPassport(owner, consumed.passport, { mergeTags: true })
    : { merged: { tags: 0, badges: 0, likes: 0 }, conflicts: [] }

  return {
    ok: true,
    purpose: consumed.purpose,
    email: consumed.targetEmail,
    merged: mergeRes.merged,
    conflicts: mergeRes.conflicts
  }
})
