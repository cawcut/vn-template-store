import { marketPrefix } from '../../../i18n/locales'

export function adminMarket() {
  return typeof window === 'undefined' ? '' : marketPrefix(window.location.pathname)
}

export function adminStorageKey(key: string) {
  const market = adminMarket()
  return market ? key + market : key
}
