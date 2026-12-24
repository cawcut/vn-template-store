type Params = Record<string, string | number | boolean | undefined>
declare global {
  interface Window {
    __GA_MEASUREMENT_ID__?: string
    dataLayer?: unknown[]
    gtag?: (...args: unknown[]) => void
  }
}
let initialized = false
export function publicAnalyticsEnabled() {
  return (
    import.meta.env.PROD &&
    typeof window !== 'undefined' &&
    /^G-[A-Z0-9]{1,60}$/.test(window.__GA_MEASUREMENT_ID__ ?? '') &&
    !/\/(?:admin|login)(?:\/|$)/.test(window.location.pathname)
  )
}
export function cleanPath(value: string) {
  return new URL(value, window.location.origin).pathname
}
export function pageType(path: string) {
  return (
    /\/(template|category|collections|collection|tag|search|about|how-to-use)(?:\/|$)/.exec(
      path
    )?.[1] ?? 'home'
  )
}
export function initAnalytics() {
  if (initialized || !publicAnalyticsEnabled()) return
  initialized = true
  window.dataLayer = window.dataLayer || []
  // Queue direct GA4 commands before loading the Google tag.
  function gtag(..._args: unknown[]) {
    window.dataLayer!.push(arguments)
  }
  window.gtag = window.gtag || gtag
  window.gtag('js', new Date())
  window.gtag('config', window.__GA_MEASUREMENT_ID__, {
    send_page_view: false,
    page_location: window.location.origin + window.location.pathname,
    page_referrer: document.referrer?.split(/[?#]/)[0] ?? '',
  })
  const script = document.createElement('script')
  script.async = true
  script.src = `https://www.googletagmanager.com/gtag/js?id=${window.__GA_MEASUREMENT_ID__}`
  document.head.append(script)
}
export function trackEvent(event: string, params: Params = {}) {
  if (!publicAnalyticsEnabled()) return
  initAnalytics()
  window.gtag!('event', event, {
    send_to: window.__GA_MEASUREMENT_ID__,
    page_location: window.location.origin + window.location.pathname,
    page_referrer: document.referrer?.split(/[?#]/)[0] ?? '',
    locale: document.documentElement.lang,
    ...params,
  })
}
