import {
  Button,
  ListBox,
  ListBoxItem,
  Popover,
  Select,
  SelectValue,
} from 'react-aria-components'
import { Globe, ChevronDown } from 'lucide-react'
import { fetchSiteLanguage } from '../../../api/showcase'
import { staticResource } from '../../../api/staticData'
import {
  LOCALE_MENU,
  localizedPath,
  marketPrefix,
  stripLocalePrefix,
  stripMarketPrefix,
  type Locale,
} from '../../../i18n/locales'
import { useLanguage, useT } from '../../../i18n/runtime'
import { OverlayScrollArea } from '../../../components/OverlayScrollArea'
import './LocaleSwitcher.css'

export function LocaleSwitcher({
  variant = 'pill',
  siteLanguage,
}: {
  variant?: 'pill' | 'footer'
  siteLanguage?: Locale
}) {
  const { locale, setLocale } = useLanguage()
  const tr = useT()
  const label = tr('common.languageMenu.label')
  return (
    <Select
      aria-label={label}
      selectedKey={locale}
      className={`showcase-locale showcase-locale-${variant}`}
      onSelectionChange={async (key) => {
        if (!key || key === locale) return
        const targetLocale = String(key)
        const defaultLocale =
          siteLanguage ??
          staticResource<{ site_language?: Locale }>('store')?.site_language ??
          (await fetchSiteLanguage(AbortSignal.timeout(4000)).catch(
            () => undefined
          ))
        const { pathname, search, hash } = window.location
        const route = stripMarketPrefix(pathname)
        const targetPath =
          targetLocale === defaultLocale
            ? stripLocalePrefix(route)
            : localizedPath(route, targetLocale)
        setLocale(targetLocale)
        // Keep the document and mounted media when changing the route locale.
        window.history.replaceState(
          window.history.state,
          '',
          marketPrefix(pathname) + targetPath + search + hash
        )
        window.dispatchEvent(
          new PopStateEvent('popstate', { state: window.history.state })
        )
      }}
    >
      <Button>
        <Globe size={16} aria-hidden="true" />
        <SelectValue />
        <ChevronDown size={16} aria-hidden="true" />
      </Button>
      <Popover
        placement={variant === 'footer' ? 'top end' : 'bottom end'}
        offset={6}
        className="showcase-locale-menu"
      >
        <OverlayScrollArea
          className="showcase-locale-scroll"
          label={label}
          tabIndex={-1}
        >
          <ListBox items={LOCALE_MENU}>
            {(item) => (
              <ListBoxItem id={item.code} textValue={item.label}>
                {item.label}
              </ListBoxItem>
            )}
          </ListBox>
        </OverlayScrollArea>
      </Popover>
    </Select>
  )
}
