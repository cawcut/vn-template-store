import { ShowcaseRoutes } from './pages/showcase/ShowcaseRoutes'
import {
  getLiveSiteLanguage,
  getServerSiteLanguage,
  subscribeSiteLanguage,
} from './api/siteLanguage'
import {
  explicitLocaleFromPath,
  localePrefix,
  marketPrefix,
  stripMarketPrefix,
  type Locale,
} from './i18n/locales'
import { staticData } from './api/staticData'
import './i18n/showcaseCatalog'
import { fetchSiteLanguage } from './api/showcase'
import { LanguageProvider, useLanguage } from './i18n/runtime'
import { LoaderBar } from './components/LoaderBar'
import {
  lazy,
  Suspense,
  useEffect,
  useLayoutEffect,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from 'react'
import { RouterProvider } from 'react-aria-components'
import {
  createBrowserRouter,
  BrowserRouter,
  RouterProvider as BrowserRouterProvider,
  useLocation,
  useNavigate,
  useHref,
  type NavigateOptions,
} from 'react-router-dom'

const AdminApplication = lazy(() => import('./AdminApplication'))

declare module 'react-aria-components' {
  interface RouterConfig {
    routerOptions: NavigateOptions
  }
}

function useAriaHref(href: string) {
  const internalHref = useHref(href)
  return /^(?:[a-z][a-z\d+.-]*:|\/\/)/i.test(href) ? href : internalHref
}

function AriaRouterBridge({ children }: { children: ReactNode }) {
  const navigate = useNavigate()
  return (
    <RouterProvider navigate={navigate} useHref={useAriaHref}>
      {children}
    </RouterProvider>
  )
}

// Set the theme on html so React Aria portals inherit the active route palette.
function RouteTheme() {
  const { pathname } = useLocation()
  const { requestedLocale } = useLanguage()
  const theme =
    pathname === '/login' ||
    pathname === '/admin' ||
    pathname.startsWith('/admin/')
      ? 'admin'
      : 'showcase'
  useLayoutEffect(() => {
    document.documentElement.dataset.appTheme = theme
    document.documentElement.lang = requestedLocale
    return () => {
      delete document.documentElement.dataset.appTheme
    }
  }, [theme, requestedLocale])
  return null
}

// The server and static publisher serve these same storefront paths.
export function AppRoutes({ staticLocale }: { staticLocale?: Locale } = {}) {
  const { pathname } = useLocation()
  const admin =
    pathname === '/login' ||
    pathname === '/admin' ||
    pathname.startsWith('/admin/')
  const [siteLocale, setSiteLocale] = useState<Locale>()
  useEffect(() => {
    if (admin || staticLocale || siteLocale) return
    const controller = new AbortController()
    void fetchSiteLanguage(controller.signal)
      .catch(() => 'en' as const)
      .then((locale) => {
        if (!controller.signal.aborted) setSiteLocale(locale)
      })
    return () => controller.abort()
  }, [admin, staticLocale, siteLocale])

  const locale = staticLocale ?? siteLocale
  if (!admin && !locale) return <LoaderBar isLoading />
  return (
    <LanguageProvider
      scope={admin ? 'admin' : 'showcase'}
      locale={admin ? undefined : locale}
    >
      <AriaRouterBridge>
        <RouteTheme />
        <Suspense fallback={<LoaderBar isLoading />}>
          {admin ? <AdminApplication /> : <ShowcaseRoutes />}
        </Suspense>
      </AriaRouterBridge>
    </LanguageProvider>
  )
}

let clientRouter: ReturnType<typeof createBrowserRouter> | undefined

function subscribePath(listener: () => void) {
  window.addEventListener('popstate', listener)
  return () => window.removeEventListener('popstate', listener)
}

function ShowcaseRouter() {
  const pathname = useSyncExternalStore(
    subscribePath,
    () => window.location.pathname,
    () => window.location.pathname
  )
  const explicitLocale = explicitLocaleFromPath(stripMarketPrefix(pathname))
  const store = staticData()?.resources.store as
    | { site_language?: Locale }
    | undefined
  const liveLanguage = useSyncExternalStore(
    subscribeSiteLanguage,
    getLiveSiteLanguage,
    getServerSiteLanguage
  )
  const locale = explicitLocale ?? liveLanguage ?? store?.site_language
  const basename =
    marketPrefix(pathname) +
    (explicitLocale ? localePrefix(explicitLocale) : '')
  return (
    <BrowserRouter basename={basename + '/'} useTransitions={false}>
      <AppRoutes staticLocale={locale} />
    </BrowserRouter>
  )
}

function AdminRouter() {
  const [router] = useState(() => {
    const { pathname } = window.location
    const site = marketPrefix(pathname)
    const explicitLocale = explicitLocaleFromPath(stripMarketPrefix(pathname))
    const locale = explicitLocale ?? staticData()?.locale
    const basename = site + (explicitLocale ? localePrefix(explicitLocale) : '')
    return (clientRouter ??= createBrowserRouter(
      [{ path: '*', element: <AppRoutes staticLocale={locale} /> }],
      { basename: basename || '/' }
    ))
  })
  return <BrowserRouterProvider router={router} />
}

export default function App() {
  const path = stripMarketPrefix(window.location.pathname)
  return /^\/(?:admin(?:\/|$)|login(?:\/|$))/.test(path) ? (
    <AdminRouter />
  ) : (
    <ShowcaseRouter />
  )
}
