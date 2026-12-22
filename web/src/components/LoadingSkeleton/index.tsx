import type { CSSProperties } from 'react'
import { useT } from '../../i18n/runtime'
import { SkeletonLoader, SkeletonBlock } from '../Skeleton'
import './styles.css'

export function LoadingSkeleton({
  layout = 'field',
  rows = layout === 'panel' ? 2 : 1,
  heights,
}: {
  layout?: 'field' | 'form' | 'panel'
  rows?: number
  heights?: CSSProperties['height'][]
}) {
  const tr = useT()
  return (
    <div
      className={`ui-loading-skeleton ui-loading-skeleton-${layout}`}
      role="status"
      aria-label={tr('common.feedback.loading')}
      aria-busy="true"
    >
      {Array.from({ length: rows }, (_, index) => (
        <div className="ui-loading-skeleton-row" key={index} aria-hidden="true">
          {layout === 'form' && (
            <SkeletonLoader
              className="ui-loading-skeleton-label"
              height={heights?.[index]}
            >
              <SkeletonBlock width="100%" height="100%" />
            </SkeletonLoader>
          )}
          <SkeletonLoader
            className="ui-loading-skeleton-control"
            height={heights?.[index]}
          >
            <SkeletonBlock width="100%" height="100%" />
          </SkeletonLoader>
        </div>
      ))}
    </div>
  )
}
