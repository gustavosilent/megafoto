import type { PassportSessionSummary } from '~/types/megafoto'

const EMPTY_SUMMARY: PassportSessionSummary = {
  signedIn: false,
  displayName: '',
  autoFillName: false,
  hasRecoveryEmail: false,
  totalStamps: 0,
  totalBadges: 0,
  totalLikesReceived: 0,
  unlinkedDeviceCount: 0
}

export function usePassport() {
  const summary = useState<PassportSessionSummary>('passport-summary', () => ({ ...EMPTY_SUMMARY }))
  const loaded = useState<boolean>('passport-summary-loaded', () => false)
  const drawerSignal = useState<number>('passport-drawer-signal', () => 0)

  async function refreshPassport(): Promise<void> {
    if (!import.meta.client) return
    try {
      const result = await $fetch<PassportSessionSummary>('/api/passport/session')
      summary.value = {
        signedIn: Boolean(result?.signedIn),
        displayName: result?.displayName || '',
        autoFillName: Boolean(result?.autoFillName),
        hasRecoveryEmail: Boolean(result?.hasRecoveryEmail),
        totalStamps: Number(result?.totalStamps || 0),
        totalBadges: Number(result?.totalBadges || 0),
        totalLikesReceived: Number(result?.totalLikesReceived || 0),
        unlinkedDeviceCount: Number(result?.unlinkedDeviceCount || 0)
      }
      loaded.value = true
    } catch {
      // Optional metadata; viewer remains fully functional offline
    }
  }

  function requestOpenPassport(): void {
    drawerSignal.value += 1
  }

  return {
    summary,
    loaded,
    drawerSignal,
    refreshPassport,
    requestOpenPassport
  }
}
