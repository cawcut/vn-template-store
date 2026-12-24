import { trackEvent } from '../../../../analytics/events'
import { useCategories } from '../../hooks/useCategories'
import { ShowcasePage } from '../../../../components/ShowcasePage'
import { TemplateList } from './TemplateList'
import { showcasePagePath } from '../../../../../../src/showcase-routes'
import { useT } from '../../../../i18n/runtime'
import { StaticNavigation } from '../../../../components/StaticNavigation'

import {
  staticData,
  staticResource,
  staticVersionExpired,
} from '../../../../api/staticData'
import { type ShowcaseLoadFailure } from '../../../../api/networkError'
import { Search } from 'lucide-react'
import { Icon } from '../../../../components/Icon'
import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import { Button } from '../../../../components/Button'
import {
  useMatch,
  useSearchParams,
  useParams,
  useLocation,
} from 'react-router-dom'

import { type Category } from '../../../../api/showcase'
import { CategoryTransition } from '../../../../components/CategoryTransition'
import { CategoryTabs } from '../../../../components/CategoryTabs'
import EmptyResult from '../../../../components/EmptyResult'
import { useShowcase } from '../../layout/ShowcaseContext'
import { useTemplateResults } from '../../hooks/useTemplateResults'

import { ShowcaseEmptyState } from '../../shared/ShowcaseEmptyState'
import { ShowcaseLoadError } from '../../shared/ShowcaseLoadError'
import '../../styles/index.css'

interface TemplateBrowserProps {
  discoveryFailure?: ShowcaseLoadFailure
  retryDiscovery?: () => void
  afterList?: ReactNode
  beforeList?: ReactNode
  listPlaceholder?: ReactNode
  waitingForCollection?: boolean
  collectionId?: string
  categoryId?: string
  tagName?: string
}

export function TemplateBrowser({
  beforeList,
  afterList,
  listPlaceholder,
  waitingForCollection = false,
  discoveryFailure,
  retryDiscovery,
  collectionId,
  tagName,
  categoryId,
}: TemplateBrowserProps = {}) {
  const tr = useT()

  const listBlocked = Boolean(listPlaceholder) || waitingForCollection
  const {
    scrollArea,
    searchPending,
    searchQuery,
    setSearchQuery,
    templateCache,
    setSearchAvailable,
    collectionName,
    categoryFilter,
    setCategoryFilter,
  } = useShowcase()
  const collectionTopic = Boolean(collectionId || collectionName)
  const topic =
    collectionTopic || tagName !== undefined || categoryId !== undefined
  const { pageNumber, categorySlug } = useParams()
  const location = useLocation()
  const numbered = topic
  const rememberedPage =
    typeof location.state?.returnTo === 'string'
      ? location.state.returnTo.match(/\/page\/(\d+)/)?.[1]
      : undefined
  const routePage = Math.max(1, Number(pageNumber ?? rememberedPage) || 1)
  const pageBase =
    location.pathname
      .replace(/\/page\/[^/]+$/, '')
      .replace(/"/g, '%22')
      .replace(/</g, '%3C') || '/'
  const pageHref = (page: number) =>
    showcasePagePath(pageBase, page) + location.search
  const nextPage = useRef<HTMLButtonElement>(null)
  const detailOpen = Boolean(useMatch('/template/:templateSlug/:templateId'))
  const [params, setParams] = useSearchParams()
  const categoriesResource = useCategories(!topic)
  const categories = categoriesResource.data?.items ?? []
  const categoriesFailure = categoriesResource.error
  const [categoryScrollTop, setCategoryScrollTop] = useState(0)
  const browsingHome =
    !topic && !searchPending && !searchQuery && !params.has('tag')
  const q = searchQuery
  const tag = tagName ?? params.get('tag') ?? ''
  const category =
    categoryId ??
    (topic
      ? ''
      : categorySlug
        ? String(
            categories.find((item) => item.slug === categorySlug)?.id ??
              staticResource<Category>('currentCategory')?.id ??
              ''
          )
        : categoryFilter)
  const filters = new URLSearchParams()
  if (q.trim()) filters.set('q', q.trim())
  if (tag.trim()) filters.set('tag', tag.trim())
  if (category) filters.set('category_id', category)
  if (collectionId) filters.set('collection_id', collectionId)
  const filterKey =
    filters.toString() + (numbered ? `&view_page=${routePage}` : '')
  const cache = useRef(templateCache)
  const publishedList = staticData()?.list
  if (publishedList && !cache.current.has(publishedList.key))
    cache.current.set(publishedList.key, publishedList)

  const [request, setRequest] = useState(() => ({
    key: filterKey,
    page: listBlocked
      ? routePage
      : (cache.current.get(filterKey)?.page ?? routePage),
    retry: 0,
  }))
  const page =
    request.key === filterKey
      ? request.page
      : (cache.current.get(filterKey)?.page ?? routePage)
  const {
    result,
    pending,
    failed,
    failure,
    retry: retryResults,
  } = useTemplateResults({
    cache,
    filterKey,
    page,
    numbered,
    topic,
    listBlocked,
    searchPending,
    attempt: request.retry,
  })
  const trackedSearch = useRef('')
  useEffect(() => {
    if (!q.trim()) {
      trackedSearch.current = ''
      return
    }
    if (
      detailOpen ||
      searchPending ||
      pending ||
      failed ||
      listBlocked ||
      result.key !== filterKey ||
      result.page < 1
    )
      return
    const key =
      q.trim() + ':' + category + ':' + tag + ':' + (collectionId ?? '')
    if (trackedSearch.current === key) return
    trackedSearch.current = key
    trackEvent('search', {
      search_scope: 'templates',
      search_term: q.trim().slice(0, 100),
      result_count: result.total,
    })
  }, [
    q,
    category,
    tag,
    collectionId,
    detailOpen,
    searchPending,
    pending,
    failed,
    listBlocked,
    result,
    filterKey,
  ])
  const hasDisplay = result.page > 0
  const current = result.key === filterKey && hasDisplay
  const hasTemplates = result.items.length > 0
  const isUnfiltered = !q.trim() && !category
  useLayoutEffect(() => {
    if (!listBlocked && current && (hasTemplates || isUnfiltered)) {
      setSearchAvailable(hasTemplates)
    }
  }, [listBlocked, current, hasTemplates, isUnfiltered, setSearchAvailable])
  const displayedFilters = new URLSearchParams(result.key)
  const hideResults =
    waitingForCollection ||
    searchPending ||
    (numbered && result.page !== routePage) ||
    (displayedFilters.get('q') ?? '') !== q.trim() ||
    (displayedFilters.get('tag') ?? '') !== tag.trim() ||
    (displayedFilters.get('collection_id') ?? undefined) !== collectionId ||
    (categoryId !== undefined &&
      displayedFilters.get('category_id') !== categoryId)
  const showSkeleton = (!hasDisplay || hideResults) && !failed
  const canLoadMore =
    !listBlocked &&
    current &&
    !searchPending &&
    !pending &&
    !failed &&
    result.hasMore &&
    page === result.page

  useEffect(() => {
    const viewport = scrollArea.current
    const target = nextPage.current
    if (numbered || !canLoadMore || detailOpen || !viewport || !target) return
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return
        observer.disconnect()
        setRequest({ key: filterKey, page: result.page + 1, retry: 0 })
      },
      { root: viewport, rootMargin: '0px 0px 240px 0px' }
    )
    observer.observe(target)
    return () => observer.disconnect()
  }, [canLoadMore, detailOpen, filterKey, result.page])

  useEffect(() => {
    const area = scrollArea.current
    if (!browsingHome || !area) {
      setCategoryScrollTop(0)
      return
    }
    // Release the extra height as the visitor scrolls back up.
    const releaseSpace = () => {
      setCategoryScrollTop((top) => Math.min(top, Math.max(0, area.scrollTop)))
    }
    area.addEventListener('scroll', releaseSpace, { passive: true })
    return () => area.removeEventListener('scroll', releaseSpace)
  }, [browsingHome, scrollArea])

  function retryTemplates(page: number) {
    if (staticVersionExpired()) {
      window.location.reload()
      return
    }
    retryResults()
    setRequest({ key: filterKey, page, retry: request.retry + 1 })
  }

  function retryCategoryList() {
    categoriesResource.retry()
  }

  function changeFilter(name: string, value: string) {
    const next = new URLSearchParams(params)
    if (
      name === 'category_id'
        ? category === value
        : next.get(name) === (value || null)
    )
      return
    if (name === 'category_id' && browsingHome) {
      // Shorter results must still leave room for the current scroll offset.
      setCategoryScrollTop(scrollArea.current?.scrollTop ?? 0)
    }
    if (value) next.set(name, value)
    else next.delete(name)
    setRequest({ key: '', page: 1, retry: 0 })
    if (name === 'category_id') {
      setCategoryFilter(value)
    } else setParams(next)
  }

  const empty =
    !pending &&
    !searchPending &&
    !failed &&
    current &&
    result.items.length === 0
  const filtered = Boolean(q.trim() || (!topic && (category || tag.trim())))
  const homeEmpty = empty && !filtered && !topic

  const displayedCategory =
    new URLSearchParams(hasDisplay ? result.key : filterKey).get(
      'category_id'
    ) ?? ''
  const paginationFailed = failed && current && page > result.page
  const blockingFailure =
    (failed && !paginationFailed) || (discoveryFailure && !searchPending)
  const listStatus =
    listPlaceholder ??
    (blockingFailure ? (
      <ShowcaseLoadError
        failure={discoveryFailure ?? failure}
        onRetry={() => {
          if (discoveryFailure) retryDiscovery?.()
          if (categoriesFailure) retryCategoryList()
          retryTemplates(numbered ? routePage : 1)
        }}
      />
    ) : undefined)
  return (
    <ShowcasePage
      className={topic ? 'showcase-collection' : undefined}
      style={
        browsingHome && !empty && categoryScrollTop > 0
          ? { minHeight: `calc(100% + ${categoryScrollTop}px)` }
          : undefined
      }
    >
      {beforeList}
      {listStatus ?? (
        <>
          {browsingHome && !homeEmpty && !showSkeleton && (
            <h2 className="showcase-browse-title">
              {tr('showcase.text.browseTemplates')}
            </h2>
          )}
          {!topic && categories.length > 0 && (
            <StaticNavigation
              label={tr('showcase.categories.templateCategories')}
              links={categories.map((category) => ({
                href:
                  '/category/' +
                  encodeURIComponent(category.slug ?? String(category.id)),
                label: category.name,
              }))}
            />
          )}
          {!topic &&
            (categoriesFailure ? (
              <ShowcaseLoadError
                failure={categoriesFailure}
                onRetry={retryCategoryList}
              />
            ) : (
              (categories.length > 0 || category) && (
                <CategoryTabs
                  categories={categories}
                  selected={category}
                  onChange={(id) => changeFilter('category_id', id)}
                />
              )
            ))}
          <CategoryTransition
            category={hasDisplay ? displayedCategory : null}
            order={['', ...categories.map((item) => String(item.id))]}
          >
            <TemplateList
              items={hasDisplay && !hideResults ? result.items : []}
              total={result.total}
              listKey={filterKey}
              pending={pending}
              showSkeleton={showSkeleton}
              hasDisplay={hasDisplay}
              topic={topic}
              showCount={!empty}
              countPending={
                showSkeleton || searchPending || (pending && Boolean(q.trim()))
              }
              toolbar={
                tag &&
                tagName === undefined && (
                  <Button
                    className="showcase-tag"
                    onPress={() => changeFilter('tag', '')}
                  >
                    {tr('showcase.templateBrowser.clearTag', { tag: tag })}
                  </Button>
                )
              }
              emptyState={
                empty &&
                (filtered ? (
                  <EmptyResult
                    className="showcase-empty"
                    title={tr('common.empty.noMatchingTemplates')}
                    description={tr('common.empty.tryADifferentSearchKeyword')}
                    icon={<Icon icon={Search} />}
                    action={{
                      label: tr('common.actions.clearSearchTitleCase'),
                      onPress: () => setSearchQuery(''),
                    }}
                  />
                ) : (
                  <ShowcaseEmptyState
                    page={
                      collectionTopic
                        ? 'collection'
                        : topic
                          ? 'topic'
                          : 'templates'
                    }
                  />
                ))
              }
              pagination={
                numbered && !blockingFailure
                  ? { mode: 'route', page: routePage, href: pageHref }
                  : undefined
              }
              footerError={
                paginationFailed ? (
                  <ShowcaseLoadError
                    failure={failure}
                    onRetry={() => retryTemplates(page)}
                  />
                ) : undefined
              }
              crawlLinks={
                !numbered && hasDisplay
                  ? [
                      ...(result.page > 1
                        ? [
                            {
                              href: showcasePagePath(pageBase, result.page - 1),
                              label: tr('showcase.pagination.previousPage'),
                            },
                          ]
                        : []),
                      ...(result.hasMore
                        ? [
                            {
                              href: showcasePagePath(pageBase, result.page + 1),
                              label: tr('showcase.pagination.nextPage'),
                            },
                          ]
                        : []),
                    ]
                  : undefined
              }
              loadMore={
                !numbered &&
                (canLoadMore ||
                  (pending && hasDisplay && request.page > result.page))
                  ? {
                      ref: nextPage,
                      pending,
                      onPress: () =>
                        setRequest({
                          key: filterKey,
                          page: result.page + 1,
                          retry: 0,
                        }),
                    }
                  : undefined
              }
            />
          </CategoryTransition>
        </>
      )}
      {afterList}
    </ShowcasePage>
  )
}
