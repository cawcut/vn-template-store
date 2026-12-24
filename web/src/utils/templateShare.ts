import type { TemplateDetail } from '../api/showcase'
import {
  explicitLocaleFromPath,
  marketPrefix,
  stripMarketPrefix,
} from '../i18n/locales'
import { templateShortPath } from '../../../src/showcase-routes'

/** Admin shares the public store; public previews retain their market and language. */
export function templateShareUrl(
  detail: TemplateDetail,
  location: Pick<Location, 'pathname' | 'origin'>,
  admin = false
) {
  if (admin && detail.showcase_url)
    return new URL(
      detail.showcase_url.replace(/\/$/, '') + templateShortPath(detail.id)
    ).href
  const locale = explicitLocaleFromPath(stripMarketPrefix(location.pathname))
  return new URL(
    marketPrefix(location.pathname) +
      (locale ? `/${locale}` : '') +
      templateShortPath(detail.id),
    location.origin
  ).href
}

export const shareNetworks = [
  { service: 'whatsapp', name: 'WhatsApp', fallback: 'W' },
  { service: 'telegram', name: 'Telegram', fallback: '➤' },
  { service: 'facebook', name: 'Facebook', fallback: 'f' },
  { service: 'x', name: 'X', fallback: '𝕏' },
  { service: 'pinterest', name: 'Pinterest', fallback: 'P' },
  { service: 'email', name: 'Email', fallback: '@' },
] as const

/** Social platforms use AddToAny; email opens the native composer directly. */
export function platformShareUrl(
  service: (typeof shareNetworks)[number]['service'],
  url: string,
  title: string
) {
  if (service === 'email')
    return `mailto:?subject=${encodeURIComponent(title.replace(/[\r\n]+/g, ' '))}&body=${encodeURIComponent(title + '\r\n' + url)}`
  return `https://www.addtoany.com/add_to/${service}?${new URLSearchParams({ linkurl: url, linkname: title })}`
}
