declare global {
  interface Window {
    dataLayer?: unknown[]
    gtag?: (...args: unknown[]) => void
  }
}

export default defineNuxtPlugin(() => {
  if (!import.meta.client) return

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
    if (path.startsWith('/admin') || !window.gtag) return
    window.setTimeout(() => {
      window.gtag?.('event', 'page_view', {
        page_path: path,
        page_location: window.location.href,
        page_title: document.title
      })
    }, 0)
  }

  const router = useRouter()
  sendPageView(router.currentRoute.value.fullPath)
  router.afterEach((to) => {
    sendPageView(to.fullPath)
  })
})
