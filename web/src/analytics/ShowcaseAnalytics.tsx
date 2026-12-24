import { stripMarketPrefix } from '../i18n/locales'
import { useEffect, useRef } from 'react'
import { useLocation } from 'react-router-dom'
import { pageType, trackEvent } from './events'

export function ShowcaseAnalytics() {
  const location = useLocation()
  const lastPage = useRef('')
  useEffect(() => {
    // Detail views report only after the template has loaded successfully.
    if (pageType(location.pathname) === 'template') {
      lastPage.current = ''
      return
    }
    const key = location.pathname
    if (lastPage.current === key) return
    lastPage.current = key
    trackEvent('page_view', {
      page_type: pageType(key),
      display_mode: 'standalone',
    })
  }, [location.pathname])
  useEffect(() => {
    function onClick(event: MouseEvent) {
      const anchor = (event.target as Element)?.closest?.('a[href]')
      if (!(anchor instanceof HTMLAnchorElement)) return
      const url = new URL(anchor.href)
      const internalGuide =
        url.origin === window.location.origin &&
        stripMarketPrefix(url.pathname).replace(/\/$/, '') === '/how-to-use'
      const externalGuide =
        url.origin === 'https://vlognow.me' &&
        url.pathname.replace(/\/$/, '') === '/help/templates/template-store'
      if (internalGuide || externalGuide) {
        const sourceType = pageType(window.location.pathname)
        trackEvent('How_To_Use_Click', {
          source_page: window.location.pathname,
          source_type: sourceType,
          link_url: url.origin + url.pathname,
          link_position: anchor.closest('footer')
            ? 'footer'
            : sourceType === 'about'
              ? 'about'
              : sourceType === 'template'
                ? 'template_detail'
                : 'content',
        })
        return
      }
      if (
        !/^https?:$/.test(url.protocol) ||
        url.origin === window.location.origin
      )
        return
      const download =
        (url.hostname === 'vlognow.me' && url.pathname === '/download') ||
        /(^|\.)(apps\.apple\.com|play\.google\.com)$/.test(url.hostname)
      trackEvent(download ? 'Download_Click_Nav' : 'Outbound_Link_Click', {
        link_url: url.origin + url.pathname,
        link_position: anchor.closest('header')
          ? 'header'
          : anchor.closest('footer')
            ? 'footer'
            : 'content',
        target_platform:
          url.hostname === 'apps.apple.com'
            ? 'ios'
            : url.hostname === 'play.google.com'
              ? 'android'
              : 'web',
      })
    }
    document.addEventListener('click', onClick, true)
    return () => document.removeEventListener('click', onClick, true)
  }, [])
  return null
}
