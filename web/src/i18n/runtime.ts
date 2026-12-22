import {
  createElement,
  createContext,
  useContext,
  useMemo,
  useSyncExternalStore,
  type ReactNode,
} from 'react'
import {
  createTranslator,
  type RichTranslationValues,
  type AbstractIntlMessages,
} from 'use-intl/core'
import { mergeMessages } from './mergeMessages'
import type { MessageKey, MessageValues } from './types'
import { common } from './messages/en.json'
import {
  currentLanguageScope,
  languageSnapshot,
  subscribeLanguage,
  writeLanguagePreference,
  defaultLocale,
  type LanguageScope,
} from './languageStore'

type Values = MessageValues
const catalogs: Record<LanguageScope, Record<string, AbstractIntlMessages>> = {
  admin: { en: { common } },
  showcase: { en: { common } },
}
const translators = new Map<string, ReturnType<typeof createTranslator>>()
/** Register a loaded catalog; absent languages retain the English fallback. */
export function registerMessages(
  scope: LanguageScope,
  messages: AbstractIntlMessages,
  locale = defaultLocale
) {
  catalogs[scope][locale] = mergeMessages(
    catalogs[scope][locale] ?? catalogs[scope].en,
    messages
  )
  translators.delete(`${scope}:${locale}`)
}
export const registerEnglishMessages = registerMessages
function effectiveLocale(scope: LanguageScope, requested: string) {
  return catalogs[scope][requested] ? requested : defaultLocale
}
function formatter(scope: LanguageScope, requested = defaultLocale) {
  const locale = effectiveLocale(scope, requested)
  const key = `${scope}:${locale}`
  let result = translators.get(key)
  if (!result) {
    result = createTranslator({
      locale,
      messages: catalogs[scope][locale],
      onError: (error) => {
        if (import.meta.env?.DEV) console.error(error)
      },
    })
    translators.set(key, result)
  }
  return result
}
/** Pure formatting for non-React helpers. Never stores a request-specific server locale. */
export function translate(key: MessageKey, values?: Values): string {
  const scope = currentLanguageScope()
  const selected = key.startsWith('showcase.') ? 'showcase' : scope
  return formatter(
    selected,
    typeof window === 'undefined' ? defaultLocale : languageSnapshot(scope)
  )(key, values)
}
const LocaleContext = createContext<string | undefined>(undefined)
const ScopeContext = createContext<LanguageScope | undefined>(undefined)
export function LanguageProvider({
  scope,
  children,
  locale,
}: {
  scope: LanguageScope
  locale?: string
  children: ReactNode
}) {
  return createElement(
    ScopeContext.Provider,
    { value: scope },
    createElement(LocaleContext.Provider, { value: locale }, children)
  )
}
export function useLanguage() {
  const scope = useContext(ScopeContext) ?? currentLanguageScope()
  const routeLocale = useContext(LocaleContext)
  const storedLocale = useSyncExternalStore(
    (listener) => subscribeLanguage(scope, listener),
    () => languageSnapshot(scope),
    () => defaultLocale
  )
  const requestedLocale = routeLocale ?? storedLocale
  // Unsupported/untranslated choices never expose missing-message placeholders or fake translations.
  return {
    scope,
    requestedLocale,
    locale: effectiveLocale(scope, requestedLocale),
    setLocale: (value: string) => writeLanguagePreference(scope, value),
  }
}
export function useT() {
  const { scope, requestedLocale } = useLanguage()
  return useMemo(
    () => (key: MessageKey, values?: Values) =>
      formatter(
        key.startsWith('showcase.') ? 'showcase' : scope,
        requestedLocale
      )(key, values),
    [scope, requestedLocale]
  )
}

/** Rich text stays one translatable sentence while controls retain their behavior. */
export function useRichT() {
  const { scope, requestedLocale } = useLanguage()
  return useMemo(
    () => (key: MessageKey, values: RichTranslationValues) =>
      formatter(
        key.startsWith('showcase.') ? 'showcase' : scope,
        requestedLocale
      ).rich(key, values),
    [scope, requestedLocale]
  )
}

/** Explicit scope/locale formatter for server or non-React consumers. */
export function formatMessage(
  scope: LanguageScope,
  key: MessageKey,
  values?: MessageValues,
  locale = defaultLocale
): string {
  return formatter(key.startsWith('showcase.') ? 'showcase' : scope, locale)(
    key,
    values
  )
}
