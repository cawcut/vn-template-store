import { TemplateShareButton } from './TemplateShareButton'
import type { ReactNode } from 'react'
import { Button, Heading } from 'react-aria-components'
import { useT } from '../../../../i18n/runtime'
import { useTemplateUses } from '../../../../api/templateUses'
import {
  formatDuration,
  type Template,
  type TemplateDetail,
} from '../../../../api/showcase'
import { OverlayScrollArea } from '../../../../components/OverlayScrollArea'
import { SkeletonBlock, SkeletonLoader } from '../../../../components/Skeleton'
import { TemplateMetadataIcon } from '../../../../components/TemplateMetadataIcon'
import { ShowcaseLoadError } from '../../shared/ShowcaseLoadError'
import type { TemplateDetailProblem } from '../../hooks/useTemplateDetailResource'
export function TemplateDetailPanel({
  summary,
  detail,
  problem,
  loading,
  admin,
  onRetry,
  onSelectTag,
  actions,
}: {
  summary?: Template
  detail?: TemplateDetail
  problem?: Exclude<TemplateDetailProblem, 'missing'>
  loading: boolean
  admin: boolean
  onRetry: () => void
  onSelectTag: (tag: string) => void
  actions: ReactNode
}) {
  const tr = useT()
  const applyNum = useTemplateUses(
    admin ? undefined : summary?.id,
    summary?.apply_num ?? 0
  )
  return (
    <OverlayScrollArea
      label={tr('showcase.scrollbars.previewScroll')}
      className="showcase-detail"
      role="region"
      aria-label={tr('showcase.text.templateInformation')}
      tabIndex={0}
    >
      <div className="showcase-detail-title">
        <Heading slot="title" level={1}>
          {summary?.title ?? tr('showcase.templateDetailPage.templateDetails')}
        </Heading>
        {detail && !problem && detail.status !== 'unlisted' && (
          <TemplateShareButton key={detail.id} detail={detail} admin={admin} />
        )}
      </div>
      {problem && (
        <ShowcaseLoadError
          failure={problem}
          onRetry={() => {
            onRetry()
          }}
        />
      )}
      {loading && (
        <>
          <SkeletonLoader
            className="showcase-detail-skeleton"
            height="auto"
            role="status"
            aria-label={tr('showcase.text.loadingTemplateDetails')}
          >
            <div className="showcase-skeleton-tags" aria-hidden="true">
              <SkeletonBlock />
              <SkeletonBlock />
              <SkeletonBlock />
            </div>
            <div className="showcase-skeleton-copy" aria-hidden="true">
              <SkeletonBlock />
              <SkeletonBlock />
            </div>
            <div className="showcase-skeleton-app" aria-hidden="true">
              <SkeletonBlock />
            </div>
          </SkeletonLoader>
        </>
      )}
      {detail && (
        <>
          {detail.description && (
            <p className="showcase-description">{detail.description}</p>
          )}
          <div className="showcase-meta">
            <span>
              <TemplateMetadataIcon kind="uses" />
              {tr('showcase.templateCard.other', { applyNum })}
            </span>
            {detail.duration && detail.duration > 0 ? (
              <span
                aria-label={tr('showcase.preview.duration', {
                  value: formatDuration(detail.duration),
                })}
              >
                <TemplateMetadataIcon kind="duration" />
                {formatDuration(detail.duration)}
              </span>
            ) : null}
            {detail.clips > 0 && (
              <span>
                <TemplateMetadataIcon kind="footage" />
                {tr('showcase.templateDetailPage.other', {
                  clips: detail.clips,
                })}
              </span>
            )}
          </div>
          {detail.tags.length > 0 && (
            <div className="showcase-tags">
              {detail.tags.map((tag, index) => (
                <Button
                  key={`${tag}-${index}`}
                  isDisabled={admin}
                  onPress={() => onSelectTag(tag)}
                >
                  {tag}
                </Button>
              ))}
            </div>
          )}
          {(!admin || detail.status !== 'unlisted') && actions}
          {admin && detail.status === 'unlisted' && (
            <p className="showcase-description">
              {tr(
                'showcase.text.thisTemplateIsUnpublishedPublishItBeforeSharingWithTheVN'
              )}
            </p>
          )}
        </>
      )}
    </OverlayScrollArea>
  )
}
