import { getOwnerToken } from '../../utils/ownerAuth'
import { resolveActivePassport } from '../../utils/passportAuth'
import { getPassportAccountDetails } from '../../utils/passportStore'
import { getDb, isDatabaseConfigured } from '../../utils/db'
import { and, count, eq, isNull } from 'drizzle-orm'
import { tags } from '../../database/schema'
import { localPassport } from '../../utils/localStore'
import type { PassportSessionSummary } from '~/types/megafoto'

export default defineEventHandler(async (event): Promise<PassportSessionSummary> => {
  setHeader(event, 'Cache-Control', 'private, no-store')
  const owner = getOwnerToken(event)
  const activePassport = await resolveActivePassport(event)

  if (!activePassport) {
    let unlinkedDeviceCount = 0
    if (owner) {
      const db = getDb()
      if (db) {
        const [row] = await db
          .select({ total: count() })
          .from(tags)
          .where(and(eq(tags.owner_token, owner), isNull(tags.passportId), isNull(tags.passport)))
        unlinkedDeviceCount = Number(row?.total ?? 0)
      } else if (!isDatabaseConfigured()) {
        unlinkedDeviceCount = localPassport().owned(owner).filter(t => !t.passport && !t.passportId).length
      }
    }
    return {
      signedIn: false,
      displayName: '',
      autoFillName: false,
      hasRecoveryEmail: false,
      totalStamps: 0,
      totalBadges: 0,
      totalLikesReceived: 0,
      unlinkedDeviceCount
    }
  }

  const details = await getPassportAccountDetails(activePassport, owner)
  return {
    signedIn: true,
    displayName: details.account.displayName,
    autoFillName: details.account.autoFillName,
    hasRecoveryEmail: Boolean(details.account.recoveryEmail && details.account.emailVerified),
    totalStamps: details.stats.totalMatches,
    totalBadges: details.stats.totalBadges,
    totalLikesReceived: details.stats.totalLikesReceived,
    unlinkedDeviceCount: details.unlinkedDeviceCount
  }
})
