import { useLayoutEffect, useRef, useState } from 'react'
import { useT } from '../../../i18n/runtime'
import type { TemplateResultCache } from '../lib/templateResults'
import type { ShowcaseContextValue } from '../layout/ShowcaseContext'
import { useShowcaseRoute } from './useShowcaseRoute'
import { useShowcaseSearch } from './useShowcaseSearch'
import { useShowcaseScroll } from './useShowcaseScroll'
import { useStoreProfile } from './useStoreProfile'
import { collectionPath, tagPath } from '../../../../../src/showcase-routes'

export function useShowcaseLayout() {
  const tr = useT()
  const scrollArea = useRef<HTMLDivElement>(null)
  const [templateCache] = useState<TemplateResultCache>(() => new Map())
  const [categoryFilter, setCategoryFilter] = useState('')
  const route = useShowcaseRoute()
  const guide = route.location.pathname === '/how-to-use'
  const about = route.location.pathname === '/about' || guide
  const {
    location,
    collectionScope,
    tagName,
    categorySlug,
    detail,
    rememberedPath,
    memories,
    collections,
    collectionName,
    collection,
    categories,
    categoryName,
    missing,
    unavailable,
    directory,
  } = route
  const storeResource = useStoreProfile()
  const store =
    storeResource.data?.store_name?.trim() ||
    tr('showcase.showcaseLayout.vNTemplateStore')
  const search = useShowcaseSearch(route)
  const query = search.query
  const listPath = collectionScope
    ? collectionPath(collectionScope)
    : tagName
      ? tagPath(tagName)
      : categorySlug
        ? `/category/${encodeURIComponent(categorySlug)}`
        : '/'
  const scrollParams = new URLSearchParams(location.search)
  if (collectionScope) {
    scrollParams.delete('collection_id')
    scrollParams.delete('collection_name')
    scrollParams.delete('by')
  }
  if (tagName) scrollParams.delete('tag')
  const sourcePath = detail ? rememberedPath || listPath : location.pathname
  const scrollPath = sourcePath
  if (
    scrollPath === '/' &&
    !scrollParams.has('q') &&
    !scrollParams.has('tag')
  ) {
    scrollParams.delete('category_id')
  }
  const scrollKey = scrollPath + (scrollParams.size ? `?${scrollParams}` : '')
  useShowcaseScroll(
    scrollArea,
    scrollKey + (query ? `#search=${encodeURIComponent(query)}` : '')
  )
  useLayoutEffect(() => {
    if (detail || about) return
    if (!collectionScope)
      memories.current[collections ? 'collections' : 'templates'] =
        location.pathname + location.search
    document.title = store
  }, [location.pathname, location.search, collections, detail, store, about])
  const context: ShowcaseContextValue = {
    store,
    templateCache,
    scrollArea,
    searchQuery: query,
    setSearchQuery: search.setSearchQuery,
    searchPending: search.pending,
    setSearchAvailable: search.setSearchAvailable,
    collectionName,
    tagName,
    categorySlug,
    categoryFilter,
    setCategoryFilter,
    categories,
    collection,
  }
  return {
    context,
    store,
    scrollArea,
    storeResource,
    missing,
    unavailable,
    metadata: {
      notFound: missing || unavailable,
      searching: !about && !detail && Boolean(query.trim()),
      title: unavailable
        ? tr('showcase.availability.title')
        : missing
          ? tr('common.error.pageNotFound')
          : store,
      topic:
        (guide
          ? tr('showcase.guide.title')
          : about
            ? tr('showcase.about.title')
            : undefined) ||
        collection.data?.name ||
        tagName ||
        categoryName ||
        (directory ? tr('showcase.text.collections') : undefined),
      logo: storeResource.data?.logo,
    },
    header: {
      about,
      guide,
      store,
      logo: storeResource.data?.logo,
      siteLanguage: storeResource.data?.site_language,
      templatesHref:
        !about && !collections && !detail
          ? location.pathname + location.search
          : memories.current.templates,
      collectionsHref:
        directory && !detail
          ? location.pathname + location.search
          : memories.current.collections,
      collections,
      search: {
        visible: !about && !detail && !missing && !unavailable,
        available: search.showSearch,
        directory,
        inputRef: search.inputRef,
        input: search.input,
        onSelectTag: search.onSelectTag,
        placeholder: directory
          ? tr('showcase.placeholders.searchCollections')
          : collectionScope
            ? tr('showcase.search.in', {
                name:
                  collection.data?.name ??
                  collectionName ??
                  tr('showcase.placeholders.collection'),
              })
            : tagName
              ? tr('showcase.search.in', { name: tagName })
              : tr('showcase.placeholders.searchByNameOrTypeForTags'),
      },
    },
  }
}
export type ShowcaseHeaderModel = ReturnType<typeof useShowcaseLayout>['header']
