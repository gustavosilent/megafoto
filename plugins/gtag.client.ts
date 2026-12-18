declare global {
  interface Window {
    megafotoAnalyticsConsent?: boolean
    dataLayer?: unknown[]
    gtag?: (...args: unknown[]) => void
  }
}

export default defineNuxtPlugin(() => {
  if (!import.meta.client || window.megafotoAnalyticsConsent !== true) return
  if (location.search || location.hash || location.pathname.startsWith('/admin')) return

  const runtimeConfig = useRuntimeConfig()
  const measurementId = String(runtimeConfig.public.gaMeasurementId || '').trim()
  if (!/^(?:G|GTM)-[A-Z0-9]+$/i.test(measurementId)) return

  const isGtm = /^GTM-/i.test(measurementId)

  window.dataLayer = window.dataLayer || []
  window.gtag = function gtag() {
    // Google tag runtime expects the Arguments object pushed onto dataLayer
    // eslint-disable-next-line prefer-rest-params
    window.dataLayer?.push(arguments)
  }

  window.gtag('js', new Date())
  if (isGtm) {
    window.dataLayer.push({ 'gtm.start': Date.now(), event: 'gtm.js' })
  } else {
    window.gtag('config', measurementId, {
      page_location: location.origin + '/',
      page_referrer: '',
      page_title: 'GREMIO360',
      send_page_view: false,
      anonymize_ip: true
    })
  }

  const scriptId = 'megafoto-ga4-gtag'
  if (!document.getElementById(scriptId)) {
    const script = document.createElement('script')
    script.id = scriptId
    script.async = true
    script.src = isGtm
      ? `https://www.googletagmanager.com/gtm.js?id=${encodeURIComponent(measurementId)}`
      : `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(measurementId)}`
    document.head.appendChild(script)
  }

  function sendPageView(path: string): void {
    if (path.startsWith('/admin') || !window.megafotoAnalyticsConsent) return
    try {
      window.gtag?.('event', 'page_view', {
        page_path: '/', page_location: location.origin + '/', page_referrer: '', page_title: 'GREMIO360'
      })
    } catch { /* Optional integration. */ }
  }

  const router = useRouter()
  sendPageView(router.currentRoute.value.path)
  router.afterEach(to => sendPageView(to.path))
})
