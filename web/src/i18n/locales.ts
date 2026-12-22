export {
  showcaseLocales,
  isSupportedLocale,
  explicitLocaleFromPath,
  stripLocalePrefix,
  localePrefix,
  marketPrefix,
  stripMarketPrefix,
  localizedPath,
  type Locale,
} from '../../../src/showcase-locales'
import type { Locale } from '../../../src/showcase-locales'
export const LOCALE_MENU: readonly { code: Locale; label: string }[] = [
  { code: 'en', label: 'English' },
  { code: 'pt-BR', label: 'Português' },
  { code: 'es-ES', label: 'Español' },
  { code: 'fr-FR', label: 'Français' },
  { code: 'ko', label: '한국어' },
  { code: 'hi', label: 'हिन्दी' },
  { code: 'ja', label: '日本語' },
  { code: 'zh-CN', label: '简体中文' },
  { code: 'zh-TW', label: '繁體中文' },
]
