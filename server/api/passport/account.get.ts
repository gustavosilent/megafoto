import { getOwnerToken } from '../../utils/ownerAuth'
import { hasMatchingDownloadableKey, resolveActivePassport } from '../../utils/passportAuth'
import { getPassportAccountDetails } from '../../utils/passportStore'

export default defineEventHandler(async (event) => {
  setHeader(event, 'Cache-Control', 'private, no-store')
  const activePassport = await resolveActivePassport(event)
  if (!activePassport) {
    return {
      signedIn: false,
      account: null,
      stats: null,
      stamps: [],
      badges: [],
      unlinkedDeviceCount: 0,
      conflicts: []
    }
  }
  const owner = getOwnerToken(event)
  const details = await getPassportAccountDetails(
    activePassport,
    owner,
    hasMatchingDownloadableKey(event, activePassport)
  )
  return {
    signedIn: true,
    ...details
  }
})
