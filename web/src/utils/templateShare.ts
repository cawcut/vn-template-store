import type { TemplateDetail } from '../api/showcase'
import {
  explicitLocaleFromPath,
  marketPrefix,
  stripMarketPrefix,
} from '../i18n/locales'
import { templateShortPath } from '../../../src/showcase-routes'

declare const __DEV_SHARE_PUBLIC_URL__: string
declare const __DEV_SHARE_LINK_OVERRIDE__: string

/** Admin shares the public store; public previews retain their market and language. */
export function templateShareUrl(
  detail: TemplateDetail,
  location: Pick<Location, 'pathname' | 'origin'>,
  admin = false,
  shareBase = typeof __DEV_SHARE_PUBLIC_URL__ === 'undefined'
    ? ''
    : __DEV_SHARE_PUBLIC_URL__,
  shareOverride = typeof __DEV_SHARE_LINK_OVERRIDE__ === 'undefined'
    ? ''
    : __DEV_SHARE_LINK_OVERRIDE__
) {
  if (shareOverride) return shareOverride
  if (shareBase) {
    const base = new URL(shareBase)
    const locale = explicitLocaleFromPath(stripMarketPrefix(location.pathname))
    return new URL(
      base.pathname.replace(/\/$/, '') +
        (locale ? `/${locale}` : '') +
        templateShortPath(detail.id),
      base.origin
    ).href
  }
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
  { service: 'facebook', name: 'Facebook', fallback: 'f' },
  { service: 'x', name: 'X', fallback: '𝕏' },
  { service: 'pinterest', name: 'Pinterest', fallback: 'P' },
] as const

/** Local share destinations cannot be fetched by social platforms. */
export function canShareToPlatforms(value: string) {
  try {
    const url = new URL(value)
    if (!['http:', 'https:'].includes(url.protocol)) return false
    const host = url.hostname
      .toLowerCase()
      .replace(/\.$/, '')
      .replace(/^\[|\]$/g, '')
    if (
      host === 'localhost' ||
      host.endsWith('.localhost') ||
      host.endsWith('.local')
    )
      return false
    if (host.includes(':')) {
      if (host === '::' || host === '::1' || /^(?:fc|fd|fe[89ab])/i.test(host))
        return false
      if (host.startsWith('::ffff:')) return false
      return true
    }
    if (!host.includes('.')) return false
    const octets = host.split('.').map(Number)
    if (octets.length === 4 && octets.every(Number.isInteger)) {
      const [a, b] = octets
      return !(
        a === 0 ||
        a === 10 ||
        a === 127 ||
        (a === 169 && b === 254) ||
        (a === 172 && b >= 16 && b <= 31) ||
        (a === 192 && b === 168)
      )
    }
    return true
  } catch {
    return false
  }
}

/** Selected social platforms use AddToAny's official service endpoints. */
export function platformShareUrl(
  service: (typeof shareNetworks)[number]['service'],
  url: string,
  title: string
) {
  return `https://www.addtoany.com/add_to/${service}?${new URLSearchParams({ linkurl: url, linkname: title })}`
}
