import { useMegafotoState } from './useMegafotoState'

export type AnalyticsEventParams = Record<string, string | number | boolean | undefined>

const legacyEvents = new Set([
  'archive_menu_toggle', 'fan_search_open', 'fan_search_select', 'match_switch', 'match_view',
  'next_match_subscribe', 'pins_toggle', 'placement_mode_toggle', 'poster_close', 'poster_download',
  'poster_format_switch', 'poster_open', 'poster_ready', 'poster_share', 'sector_navigate',
  'sponsor_click', 'tag_create_error', 'tag_delete_success', 'tag_edit_start', 'tag_edit_success',
  'tag_form_cancel', 'tag_link_copy', 'tag_one_pin_limit_hit', 'tag_pin_select', 'tag_whatsapp_share',
  'viewer_explore', 'vignette_toggle', 'zoom_button_click'
])

export function useAnalytics() {
  const runtimeConfig = useRuntimeConfig()
  const { activeMatch } = useMegafotoState()

  function trackEvent(name: string, params: AnalyticsEventParams = {}): void {
    if (!import.meta.client) return
    const measurementId = String(runtimeConfig.public.gaMeasurementId || '').trim()
    if (!/^(?:G|GTM)-[A-Z0-9]+$/i.test(measurementId)) return
    if (typeof window === 'undefined' || typeof window.gtag !== 'function') return
    if (window.location.pathname.startsWith('/admin')) return

    if (!window.megafotoAnalyticsConsent || !legacyEvents.has(name)) return
    const cleaned: AnalyticsEventParams = { match_id: activeMatch.value?.id }
    for (const key of ['enabled', 'is_owner', 'open']) {
      if (typeof params[key] === 'boolean') cleaned[key] = params[key]
    }
    try {
      window.gtag('event', name, cleaned)
    } catch { /* Optional integration. */ }
  }

  return { trackEvent }
}
