import {
  Navigate,
  Route,
  Routes,
  useLocation,
  useParams,
  useSearchParams,
  useMatch,
} from 'react-router-dom'
import { legacyShowcasePath } from '../../../../src/showcase-routes'
import {
  collectionsPath,
  templatePath,
  tagPath,
} from '../../../../src/showcase-routes'
import { ShowcaseLayout } from './layout/ShowcaseLayout'
import { useShowcase } from './layout/ShowcaseContext'
import { CategoryDetailPage } from './pages/CategoryDetailPage'
import { TagDetailPage } from './pages/TagDetailPage'
import { CollectionListPage } from './pages/CollectionListPage'
import { CollectionDetailPage } from './pages/CollectionDetailPage'
import TemplateDetailPage from './pages/TemplateDetailPage'
import HomePage from './pages/HomePage'
import { TemplateShortLinkPage } from './pages/TemplateShortLinkPage'
import { AboutPage } from './pages/AboutPage'
import { HowToUsePage } from './pages/HowToUsePage'
function LegacyTemplateRoute() {
  const { templateId } = useParams()
  const { search, hash } = useLocation()
  return (
    <Navigate
      to={{ pathname: templatePath(templateId ?? ''), search, hash }}
      replace
    />
  )
}

function LegacyPublicRoute() {
  const { pathname, search, hash } = useLocation()
  return <Navigate to={legacyShowcasePath(pathname) + search + hash} replace />
}

// History state survives reloads; a new document must render the full detail page.
const documentNavigationKey =
  typeof window === 'undefined'
    ? 'default'
    : (window.history.state?.key ?? 'default')

function PublicTemplateDetail() {
  const [params] = useSearchParams()
  const { collectionKey, tagName: routeTag } = useParams()
  const location = useLocation()
  const context = useShowcase()
  const tagName = routeTag ?? context.tagName
  const collection =
    collectionKey ||
    context.collectionName ||
    context.collection.data ||
    params.has('collection_name') ||
    params.has('collection_id')
  const detail = Boolean(useMatch('/template/:templateSlug/:templateId'))
  if (!detail && !collection && !tagName && params.get('tag')) {
    const next = new URLSearchParams(params)
    const tag = next.get('tag')!
    next.delete('tag')
    next.delete('category_id')
    next.delete('collection_id')
    return (
      <Navigate
        to={{ pathname: tagPath(tag), search: next.toString() }}
        replace
      />
    )
  }
  if (
    detail &&
    (!location.state?.fromList || location.key === documentNavigationKey)
  ) {
    return <TemplateDetailPage standalone />
  }
  return (
    <>
      {collection ? (
        <CollectionDetailPage />
      ) : tagName || params.has('tag') ? (
        <TagDetailPage />
      ) : context.categorySlug ? (
        <CategoryDetailPage />
      ) : (
        <HomePage />
      )}
      {detail && <TemplateDetailPage />}
    </>
  )
}

export function ShowcaseRoutes() {
  return (
    <Routes>
      <Route element={<ShowcaseLayout />}>
        <Route index element={<PublicTemplateDetail />} />
        <Route
          path="/template/:templateId"
          element={<TemplateShortLinkPage />}
        />
        <Route path="/about" element={<AboutPage />} />
        <Route path="/how-to-use" element={<HowToUsePage />} />
        <Route path="/search" element={<PublicTemplateDetail />} />
        <Route path="/page/:pageNumber" element={<PublicTemplateDetail />} />
        <Route
          path="/category/:categorySlug"
          element={<PublicTemplateDetail />}
        />
        <Route
          path="/category/:categorySlug/page/:pageNumber"
          element={<PublicTemplateDetail />}
        />
        <Route
          path="/tag/:tagName/page/:pageNumber"
          element={<PublicTemplateDetail />}
        />
        <Route
          path="/collection/:collectionKey/page/:pageNumber"
          element={<PublicTemplateDetail />}
        />
        <Route path="/tag/:tagName" element={<PublicTemplateDetail />} />
        <Route path={collectionsPath} element={<CollectionListPage />} />
        <Route
          path="/collection/:collectionKey"
          element={<PublicTemplateDetail />}
        />
        <Route
          path="/template/:templateSlug/:templateId"
          element={<PublicTemplateDetail />}
        />
      </Route>
      <Route
        path="/detail/:templateSlug/:templateId"
        element={<LegacyPublicRoute />}
      />
      <Route path="/detail/:templateId" element={<LegacyTemplateRoute />} />
      <Route path="/templates/*" element={<LegacyPublicRoute />} />
      <Route
        path="/collections/:collectionId"
        element={<LegacyPublicRoute />}
      />
      <Route path="/hot-key/:tagName" element={<LegacyPublicRoute />} />
    </Routes>
  )
}
