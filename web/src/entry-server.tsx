import {
  explicitLocaleFromPath,
  localePrefix,
  marketPrefix,
  stripMarketPrefix,
} from './i18n/locales'
import { renderToString } from 'react-dom/server'
import { MemoryRouter } from 'react-router-dom'
import { AppRoutes } from './App'
import { installStaticData, type StaticData } from './api/staticData'

// The HTTP shell and the rendered page use the same registered message catalogs.
export { formatMessage } from './i18n/runtime'

export function render(url: string, data: StaticData) {
  const explicitLocale = explicitLocaleFromPath(stripMarketPrefix(url))
  const basename =
    marketPrefix(url) + (explicitLocale ? localePrefix(explicitLocale) : '')
  installStaticData(data)
  try {
    return renderToString(
      <MemoryRouter initialEntries={[url]} basename={basename + '/'}>
        <AppRoutes staticLocale={data.locale ?? explicitLocale ?? 'en'} />
      </MemoryRouter>
    )
  } finally {
    installStaticData(undefined)
  }
}
