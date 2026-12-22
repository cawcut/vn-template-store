import { useTemplateGrid } from '../../hooks/useTemplateGrid'
import {
  useEffect,
  useRef,
  type CSSProperties,
  type ReactNode,
  type RefObject,
} from 'react'
import { type Template } from '../../../../api/showcase'
import { Button } from '../../../../components/Button'
import { Pagination } from '../../../../components/Pagination'
import { SkeletonBlock, SkeletonLoader } from '../../../../components/Skeleton'
import { StaticNavigation } from '../../../../components/StaticNavigation'
import { useT } from '../../../../i18n/runtime'
import { TemplateGrid } from './TemplateGrid'

import { TEMPLATE_PAGE_SIZE } from '../../../../../../src/showcase-policy'

/** Shared result summary, responsive cards, loading state and paging for Showcase lists. */
export function TemplateList({
  items,
  total,
  listKey,
  pending = false,
  showSkeleton = false,
  hasDisplay = true,
  topic = true,
  showCount = true,
  countPending = showSkeleton,
  emptyState,
  toolbar,
  footerError,
  pagination,
  loadMore,
  crawlLinks,
  standalone = false,
  eager = true,
}: {
  items: Template[]
  total: number
  listKey: string
  pending?: boolean
  showSkeleton?: boolean
  hasDisplay?: boolean
  topic?: boolean
  showCount?: boolean
  countPending?: boolean
  emptyState?: ReactNode
  toolbar?: ReactNode
  footerError?: ReactNode
  pagination?: { page: number } & (
    | { mode: 'route'; href: (page: number) => string; onChange?: never }
    | { mode: 'local'; onChange: (page: number) => void; href?: never }
  )
  loadMore?: {
    ref: RefObject<HTMLButtonElement | null>
    pending: boolean
    onPress: () => void
  }
  crawlLinks?: { href: string; label: string }[]
  standalone?: boolean
  eager?: boolean
}) {
  const tr = useT()
  const heading = useRef<HTMLElement>(null)
  const {
    grid,
    viewport,
    rows,
    visibleRows,
    wideCovers,
    setWideCovers,
    setFocusedTemplate,
    activeVideo,
    setActiveVideo,
    firstScreenRows,
  } = useTemplateGrid(items, { showSkeleton, listKey, pending, eager })
  const previousPage = useRef(pagination?.page)
  useEffect(() => {
    if (previousPage.current !== pagination?.page && pagination?.onChange)
      heading.current?.scrollIntoView({ block: 'start' })
    previousPage.current = pagination?.page
  }, [pagination?.page, pagination?.onChange])
  return (
    <>
      {showCount && (
        <header
          ref={heading}
          className={`showcase-category-heading${topic ? ' showcase-collection-summary' : ''}`}
        >
          <p
            className="showcase-result-count"
            aria-hidden={countPending || undefined}
          >
            {countPending
              ? ''
              : tr('common.counts.showingTemplates', {
                  visible: items.length,
                  total,
                })}
          </p>
        </header>
      )}
      {toolbar}
      {emptyState}
      <TemplateGrid
        grid={grid}
        rows={rows}
        viewport={viewport}
        pending={pending}
        showSkeleton={showSkeleton}
        visibleRows={visibleRows}
        wideCovers={wideCovers}
        setWideCovers={setWideCovers}
        setFocusedTemplate={setFocusedTemplate}
        activeVideo={activeVideo}
        setActiveVideo={setActiveVideo}
        firstScreenRows={firstScreenRows}
        suffix=""
        standalone={standalone}
      />
      {showSkeleton && (
        <div
          className="showcase-skeleton"
          role="status"
          aria-label={tr('showcase.text.loadingTemplates')}
          style={
            {
              '--showcase-cover-height': `${viewport.coverHeight}px`,
              '--showcase-column-count': viewport.columns,
              '--showcase-row-gap': `${viewport.gap}px`,
            } as CSSProperties
          }
        >
          {Array.from(
            { length: topic ? viewport.columns : viewport.columns * 2 + 2 },
            (_, index) => (
              <SkeletonLoader
                key={index}
                className="showcase-skeleton-card"
                aria-hidden="true"
              >
                <SkeletonBlock width="100%" height="100%" rounded={false} />
              </SkeletonLoader>
            )
          )}
          <span className="showcase-sr-only">
            {tr('showcase.text.loadingTemplatesVariant167713169')}
          </span>
        </div>
      )}
      {crawlLinks && (
        <StaticNavigation
          label={tr('showcase.pagination.pagination')}
          links={crawlLinks}
        />
      )}
      <div className="showcase-status">
        {footerError}
        {pagination && (!showSkeleton || hasDisplay) && (
          <Pagination
            page={pagination.page}
            isLoading={pending}
            total={Math.ceil(total / TEMPLATE_PAGE_SIZE)}
            {...(pagination.mode === 'route'
              ? { href: pagination.href }
              : { onPageChange: pagination.onChange })}
          />
        )}
        {loadMore && (
          <Button
            ref={loadMore.ref}
            isPending={loadMore.pending}
            onPress={loadMore.onPress}
          >
            {tr('showcase.text.loadMore')}
          </Button>
        )}
      </div>
    </>
  )
}
