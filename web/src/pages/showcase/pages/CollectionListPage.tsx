import { trackEvent } from '../../../analytics/events'
import { useT } from '../../../i18n/runtime'

import { SkeletonBlock, SkeletonLoader } from '../../../components/Skeleton'
import { ShowcaseLoadError } from '../shared/ShowcaseLoadError'
import { useEffect, useRef, useLayoutEffect } from 'react'
import { Search } from 'lucide-react'
import type { Collection } from '../../../api/showcase'
import { ShowcasePage } from '../../../components/ShowcasePage'
import EmptyResult from '../../../components/EmptyResult'
import { Icon } from '../../../components/Icon'
import { ShowcaseEmptyState } from '../shared/ShowcaseEmptyState'
import { CollectionCards } from '../collections/CollectionCards'
import { usePublicResource } from '../hooks/usePublicResource'
import { useShowcase } from '../layout/ShowcaseContext'

export function CollectionListPage() {
  const tr = useT()

  const resource = usePublicResource<{ items: Collection[] }>(
    'collections',
    true
  )
  const { searchPending, setSearchAvailable, searchQuery, setSearchQuery } =
    useShowcase()
  const collectionCount = resource.data?.items.length
  useLayoutEffect(() => {
    if (collectionCount !== undefined) setSearchAvailable(collectionCount > 0)
  }, [collectionCount, setSearchAvailable])
  const q = searchQuery.trim().toLocaleLowerCase()
  const items =
    resource.data?.items.filter((item) =>
      `${item.name} ${item.description}`.toLocaleLowerCase().includes(q)
    ) ?? []
  const trackedSearch = useRef('')
  useEffect(() => {
    const term = searchQuery.trim()
    if (!term) {
      trackedSearch.current = ''
      return
    }
    if (
      searchPending ||
      !resource.data ||
      resource.error ||
      trackedSearch.current === term
    )
      return
    trackedSearch.current = term
    trackEvent('search', {
      search_term: term.slice(0, 100),
      result_count: items.length,
      search_scope: 'collections',
    })
  }, [searchQuery, searchPending, resource.data, resource.error, items.length])
  const featured = items.filter((item) => item.featured)
  const unfeatured = items.filter((item) => !item.featured)
  return (
    <ShowcasePage
      className="collection-directory"
      breadcrumbs={[
        { id: 'collections', label: tr('showcase.text.collections') },
      ]}
    >
      <h1 className="showcase-sr-only">{tr('showcase.text.collections')}</h1>
      {resource.error ? (
        <ShowcaseLoadError failure={resource.error} onRetry={resource.retry} />
      ) : !resource.data || searchPending ? (
        <div
          className="collection-grid"
          role="status"
          aria-label={tr('showcase.text.loadingCollections')}
        >
          {[1, 2, 3].map((id) => (
            <SkeletonLoader className="collection-placeholder" key={id}>
              <SkeletonBlock width="100%" height="100%" rounded={false} />
            </SkeletonLoader>
          ))}
        </div>
      ) : items.length ? (
        <>
          {!!featured.length && (
            <section aria-labelledby="featured-collections-heading">
              <h2 id="featured-collections-heading">
                {tr('showcase.text.trendingCollections')}
              </h2>
              <CollectionCards items={featured} />
            </section>
          )}
          {!!featured.length && !!unfeatured.length && (
            <hr className="collection-directory-divider" />
          )}
          {!!unfeatured.length && (
            <section aria-labelledby="more-collections-heading">
              <h2 id="more-collections-heading">
                {featured.length
                  ? tr('showcase.collectionHeadings.moreCollections')
                  : tr('showcase.collectionHeadings.allCollections')}
              </h2>
              <CollectionCards items={unfeatured} />
            </section>
          )}
        </>
      ) : q && collectionCount ? (
        <EmptyResult
          className="showcase-empty"
          icon={<Icon icon={Search} />}
          title={tr('common.empty.noMatchingCollections')}
          description={tr('common.empty.tryADifferentSearchKeyword')}
          action={{
            label: tr('common.actions.clearSearchTitleCase'),
            onPress: () => setSearchQuery(''),
          }}
        />
      ) : (
        <ShowcaseEmptyState page="collections" />
      )}
    </ShowcasePage>
  )
}
