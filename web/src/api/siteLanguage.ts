import { isSupportedLocale, type Locale } from '../i18n/locales'

let liveLanguage: Locale | undefined
const listeners = new Set<() => void>()
export const getLiveSiteLanguage = () => liveLanguage
export const getServerSiteLanguage = () => undefined
export function subscribeSiteLanguage(listener: () => void) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}
export function updateSiteLanguage(value: unknown) {
  if (!isSupportedLocale(value) || value === liveLanguage) return
  liveLanguage = value
  listeners.forEach((listener) => listener())
}
