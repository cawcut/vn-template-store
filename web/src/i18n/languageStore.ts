import { explicitLocaleFromPath, showcaseLocales, stripMarketPrefix } from './locales'
export type LanguageScope = 'admin' | 'showcase'
export const languageStorageKeys: Record<LanguageScope, string> = {
  admin: 'vn-admin-language',
  showcase: 'vn-showcase-language',
}
export const defaultLocale = 'en'
export const availableLocales = showcaseLocales
const listeners = {
  admin: new Set<() => void>(),
  showcase: new Set<() => void>(),
}
const memory: Partial<Record<LanguageScope, string>> = {}
export interface LanguageStorage {
  getItem(key: string): string | null
  setItem(key: string, value: string): void
}
function storage(): LanguageStorage | undefined {
  try {
    return typeof window === 'undefined' ? undefined : window.localStorage
  } catch {
    return undefined
  }
}
export function normalizeLocale(value: string | null | undefined): string {
  if (!value || !/^[a-z]{2,3}(?:-[a-z0-9]{2,8})*$/i.test(value))
    return defaultLocale
  try {
    return Intl.getCanonicalLocales(value)[0] ?? defaultLocale
  } catch {
    return defaultLocale
  }
}
export function readLanguagePreference(
  scope: LanguageScope,
  target: LanguageStorage | undefined = storage()
): string {
  if (!target) return memory[scope] ?? defaultLocale
  try {
    return normalizeLocale(target.getItem(languageStorageKeys[scope]))
  } catch {
    return memory[scope] ?? defaultLocale
  }
}
export function writeLanguagePreference(
  scope: LanguageScope,
  value: string,
  target: LanguageStorage | undefined = storage()
) {
  const locale = normalizeLocale(value)
  memory[scope] = locale
  try {
    target?.setItem(languageStorageKeys[scope], locale)
  } catch {
    /* Private/storage-disabled contexts keep an in-memory preference. */
  }
  for (const listener of listeners[scope]) listener()
}
export function subscribeLanguage(scope: LanguageScope, listener: () => void) {
  listeners[scope].add(listener)
  const changed = (event: StorageEvent) => {
    if (event.key === languageStorageKeys[scope] || event.key === null) {
      memory[scope] = readLanguagePreference(scope)
      listener()
    }
  }
  if (typeof window !== 'undefined') window.addEventListener('storage', changed)
  return () => {
    listeners[scope].delete(listener)
    if (typeof window !== 'undefined')
      window.removeEventListener('storage', changed)
  }
}
export function currentLanguageScope(): LanguageScope {
  if (typeof window === 'undefined') return 'showcase'
  const pathname = stripMarketPrefix(window.location.pathname)
  return /^\/(?:admin(?:\/|$)|login(?:\/|$))/.test(pathname)
    ? 'admin'
    : 'showcase'
}

/** Admin is English. Storefront navigation resolves its language from the route. */
export function languageSnapshot(scope: LanguageScope): string {
  if (scope === 'admin' || typeof window === 'undefined') return defaultLocale
  return explicitLocaleFromPath(stripMarketPrefix(window.location.pathname)) ?? defaultLocale
}
