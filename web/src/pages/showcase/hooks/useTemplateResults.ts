import { useEffect, useRef, useState, type RefObject } from 'react'
import { getHomeResource } from '../../../api/homeCache'
import {
  SHOWCASE_REQUEST_TIMEOUT_MS,
  showcaseLoadFailure,
  type ShowcaseLoadFailure,
} from '../../../api/networkError'
import type { TemplatePage } from '../../../api/showcase'
import {
  fetchTemplateResult,
  type TemplateListResult,
  type TemplateResultCache,
} from '../lib/templateResults'

/** Own list request cancellation, safe cache restoration and bounded result storage. */
export function useTemplateResults({
  cache,
  filterKey,
  page,
  numbered,
  topic,
  listBlocked,
  searchPending,
  attempt,
}: {
  cache: RefObject<TemplateResultCache>
  filterKey: string
  page: number
  numbered: boolean
  topic: boolean
  listBlocked: boolean
  searchPending: boolean
  attempt: number
}) {
  const templateRetry = useRef<string | undefined>(undefined)
  const [result, setResult] = useState<TemplateListResult>(
    () =>
      (listBlocked ? undefined : cache.current.get(filterKey)) ?? {
        key: '',
        page: 0,
        items: [],
        total: 0,
        hasMore: false,
      }
  )
  const [pending, setPending] = useState(!cache.current.has(filterKey))
  const [requestFailure, setRequestFailure] = useState<{
    key: string
    kind: ShowcaseLoadFailure
  }>()
  const failed = requestFailure?.key === filterKey && !searchPending
  const failure = failed ? requestFailure.kind : undefined
  useEffect(() => {
    if (listBlocked || searchPending) return
    const restored = cache.current.get(filterKey)
    if (
      restored &&
      templateRetry.current !== filterKey &&
      page <= restored.page
    ) {
      setResult(restored)
      setPending(false)
      return
    }
    const skipShowcaseDebug = templateRetry.current === filterKey
    templateRetry.current = undefined
    const controller = new AbortController()
    let displayVersion = 0
    async function display(next: TemplateListResult) {
      const version = ++displayVersion
      if (controller.signal.aborted || version !== displayVersion) return
      setResult(next)
    }
    const cached = cache.current.get(filterKey)
    if (cached && page <= cached.page) void display(cached)
    const query = new URLSearchParams(filterKey)
    const endpoint =
      query.has('q') || query.has('tag') ? 'templates/search' : 'templates'
    query.delete('view_page')
    query.set('page', String(page))
    setPending(true)
    setRequestFailure(undefined)
    const fetchResult = numbered
      ? async (
          _key: string,
          targetPage: number,
          _cached: unknown,
          fetchPage: (page: number) => Promise<TemplatePage>
        ) => {
          if (cached && cached.page === targetPage && !skipShowcaseDebug)
            return cached
          const data = await fetchPage(targetPage)
          return {
            key: filterKey,
            page: targetPage,
            items: data.items,
            total: data.total,
            hasMore: false,
          }
        }
      : fetchTemplateResult
    void fetchResult(filterKey, page, cached, async (targetPage) => {
      const params = new URLSearchParams(query)
      params.set('page', String(targetPage))
      const homeFirstPage = !topic && !filterKey && targetPage === 1
      return getHomeResource<TemplatePage>(
        endpoint,
        {
          params,
          signal: controller.signal,
          timeout: SHOWCASE_REQUEST_TIMEOUT_MS,
          silentNetworkError: true,
          skipShowcaseDebug,
        },
        homeFirstPage ? 'templates:first-page' : undefined,
        (data) => {
          if (!controller.signal.aborted && !cached)
            void display({
              key: filterKey,
              page: 1,
              items: data.items,
              total: data.total,
              hasMore: data.items.length > 0 && data.items.length < data.total,
            })
        }
      )
    })
      .then(async (next) => {
        if (controller.signal.aborted) return
        cache.current.delete(filterKey)
        cache.current.set(filterKey, next)
        while (
          cache.current.size > 1 &&
          (cache.current.size > 20 ||
            [...cache.current.values()].reduce(
              (sum, value) => sum + value.items.length,
              0
            ) > 10000)
        )
          cache.current.delete(cache.current.keys().next().value!)
        await display(next)
      })
      .catch((error: unknown) => {
        if (!controller.signal.aborted)
          setRequestFailure({
            key: filterKey,
            kind: showcaseLoadFailure(error),
          })
      })
      .finally(() => {
        if (!controller.signal.aborted) setPending(false)
      })
    return () => controller.abort()
  }, [filterKey, page, attempt, searchPending, listBlocked])

  return {
    result,
    pending,
    failed,
    failure,
    retry: () => {
      templateRetry.current = filterKey
    },
  }
}
