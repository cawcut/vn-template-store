export const VN_DOWNLOAD = 'https://vlognow.me/download'
export const VN_STORES = {
  ios: 'https://apps.apple.com/app/id1343581380',
  android: 'https://play.google.com/store/apps/details?id=com.frontrow.vlog',
}
export function vnPlatform(userAgent: string, touchPoints = 0) {
  if (
    /iPhone|iPad|iPod/i.test(userAgent) ||
    (/Macintosh/i.test(userAgent) && touchPoints > 1)
  )
    return 'ios'
  if (/Android/i.test(userAgent)) return 'android'
  if (/HarmonyOS|OpenHarmony|HUAWEI|HMSCore/i.test(userAgent))
    return 'other-mobile'
  if (/Mobile/i.test(userAgent)) return 'other-mobile'
  return 'desktop'
}
export function vnDownloadUrl(userAgent: string, touchPoints = 0) {
  const platform = vnPlatform(userAgent, touchPoints)
  return platform === 'ios' || platform === 'android'
    ? VN_STORES[platform]
    : VN_DOWNLOAD
}
export function isEmbeddedBrowser(userAgent: string) {
  return /MicroMessenger|FBAN|FBAV|Instagram|\bLine\//i.test(userAgent)
}
export interface VNLaunchEnvironment {
  userAgent: string
  touchPoints: number
  document: Pick<
    Document,
    'addEventListener' | 'removeEventListener' | 'visibilityState'
  >
  window: Pick<Window, 'addEventListener' | 'removeEventListener'>
  navigate: (url: string) => void
  schedule: (callback: () => void, delay: number) => unknown
  cancel: (timer: unknown) => void
}
/** Custom schemes have no install-detection API. Stop fallback as soon as the app takes focus. */
export function launchVNApp(link: string, environment?: VNLaunchEnvironment) {
  const env = environment ?? {
    userAgent: navigator.userAgent,
    touchPoints: navigator.maxTouchPoints,
    document,
    window,
    navigate: (url: string) => window.location.assign(url),
    schedule: (callback: () => void, delay: number) =>
      window.setTimeout(callback, delay),
    cancel: (timer: unknown) => window.clearTimeout(timer as number),
  }
  if (isEmbeddedBrowser(env.userAgent)) return () => {}
  let timer: unknown
  let disposed = false
  const cleanup = () => {
    disposed = true
    env.cancel(timer)
    env.document.removeEventListener('visibilitychange', changed)
    env.window.removeEventListener('pagehide', cleanup)
    env.window.removeEventListener('blur', cleanup)
  }
  const changed = () => {
    if (env.document.visibilityState === 'hidden') cleanup()
  }
  if (vnPlatform(env.userAgent, env.touchPoints) !== 'desktop') {
    env.document.addEventListener('visibilitychange', changed)
    env.window.addEventListener('pagehide', cleanup)
    env.window.addEventListener('blur', cleanup)
    timer = env.schedule(() => {
      if (disposed) return
      const visible = env.document.visibilityState === 'visible'
      cleanup()
      if (visible) env.navigate(vnDownloadUrl(env.userAgent, env.touchPoints))
    }, 2200)
  }
  try {
    env.navigate(link)
  } catch {
    cleanup()
    env.navigate(vnDownloadUrl(env.userAgent, env.touchPoints))
  }
  return cleanup
}
