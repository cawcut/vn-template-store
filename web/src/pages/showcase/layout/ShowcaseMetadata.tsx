import { showcaseTitle } from '../../../../../src/showcase-title'
import { publicApi } from '../../../api/showcase'
import { getLiveSiteLanguage } from '../../../api/siteLanguage'
import { useStoreIcon } from '../../../hooks/useStoreIcon'
import { useEffect } from 'react'
import { useLocation } from 'react-router-dom'
import {
  localizedPath,
  marketPrefix,
  stripLocalePrefix,
} from '../../../i18n/locales'
import { useT, useLanguage } from '../../../i18n/runtime'
import {
  publishedPage,
  staticData,
  type StaticData,
} from '../../../api/staticData'
export function ShowcaseMetadata({
  notFound = false,
  searching,
  title,
  logo,
  topic,
}: {
  notFound?: boolean
  searching: boolean
  title: string
  topic?: string
  logo?: string
}) {
  const location = useLocation()
  const tr = useT()
  const information =
    location.pathname === '/about'
      ? {
          title: tr('showcase.about.heading'),
          description: tr('showcase.about.seoDescription'),
        }
      : location.pathname === '/how-to-use'
        ? {
            title: tr('showcase.guide.heading'),
            description: tr('showcase.guide.seoDescription'),
          }
        : undefined
  const { locale } = useLanguage()
  useStoreIcon(logo)
  useEffect(() => {
    let active = true
    function apply(meta?: StaticData['meta'], template?: string) {
      if (!active) return
      const tag = (selector: string, attribute: string, value: string) => {
        let node = document.querySelector<HTMLMetaElement>(selector)
        if (!node) {
          node = document.createElement('meta')
          node.setAttribute(
            attribute,
            selector.includes('property')
              ? selector.split('"')[1]
              : selector.split('"')[1]
          )
          document.head.append(node)
        }
        node.content = value
      }
      let robots = document.querySelector<HTMLMetaElement>(
        'meta[name="robots"]'
      )
      if (
        notFound ||
        searching ||
        location.pathname.endsWith('/search') ||
        meta?.indexable === false
      ) {
        if (!robots) {
          robots = document.createElement('meta')
          robots.name = 'robots'
          document.head.append(robots)
        }
        robots.content = 'noindex,follow'
      } else robots?.remove()
      let canonical = document.querySelector<HTMLLinkElement>(
        'link[rel="canonical"]'
      )
      if (!canonical) {
        canonical = document.createElement('link')
        canonical.rel = 'canonical'
        document.head.append(canonical)
      }
      const market = marketPrefix(window.location.pathname)
      const siteLanguage = staticData()?.resources.store as
        | { site_language?: string }
        | undefined
      const canonicalPath =
        locale === (getLiveSiteLanguage() ?? siteLanguage?.site_language)
          ? stripLocalePrefix(location.pathname)
          : localizedPath(location.pathname, locale)
      canonical.href =
        meta?.canonical ?? window.location.origin + market + canonicalPath
      const pageTitle = notFound
        ? title
        : showcaseTitle(template, information?.title ?? topic, title)
      document.title = pageTitle
      if (information) {
        tag('meta[name="description"]', 'name', information.description)
        tag('meta[property="og:title"]', 'property', pageTitle)
        tag(
          'meta[property="og:description"]',
          'property',
          information.description
        )
        tag('meta[property="og:url"]', 'property', canonical.href)
      }
      if (meta && !information) {
        tag('meta[name="description"]', 'name', meta.description)
        tag('meta[property="og:title"]', 'property', pageTitle)
        tag('meta[property="og:description"]', 'property', meta.description)
        tag('meta[property="og:url"]', 'property', meta.canonical)
        if (meta.image) tag('meta[property="og:image"]', 'property', meta.image)
        else document.querySelector('meta[property="og:image"]')?.remove()
      }
    }
    if (staticData() && !searching)
      void publishedPage(location.pathname)
        .then((data) => apply(data.meta, data.detail?.title))
        .catch(() => apply())
    else {
      const id = location.pathname.match(/\/detail\/[^/]+\/(\d+)$/)?.[1]
      if (id)
        void publicApi
          .get<{ title: string }>(`templates/${id}`)
          .then(({ data }) => apply(undefined, data.title))
          .catch(() => apply())
      else apply()
    }
    return () => {
      active = false
    }
  }, [
    location.pathname,
    locale,
    searching,
    title,
    topic,
    notFound,
    information?.title,
    information?.description,
  ])
  return null
}
