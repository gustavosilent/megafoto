import { useMegafotoState } from './useMegafotoState'

export type AnalyticsEventParams = Record<string, string | number | boolean | undefined>

export function useAnalytics() {
  const runtimeConfig = useRuntimeConfig()
  const { activeMatch } = useMegafotoState()

  function trackEvent(name: string, params: AnalyticsEventParams = {}): void {
    if (!import.meta.client) return
    const measurementId = String(runtimeConfig.public.gaMeasurementId || '').trim()
    if (!/^(?:G|GTM)-[A-Z0-9]+$/i.test(measurementId)) return
    if (typeof window === 'undefined' || typeof window.gtag !== 'function') return
    if (window.location.pathname.startsWith('/admin')) return

    const merged: AnalyticsEventParams = {
      match_slug: activeMatch.value?.slug,
      match_title: activeMatch.value?.title,
      ...params
    }

    const cleaned: Record<string, string | number | boolean> = {}
    for (const [key, value] of Object.entries(merged)) {
      if (value !== undefined) {
        cleaned[key] = value
      }
    }

    window.gtag('event', name, cleaned)
  }

  return { trackEvent }
}
