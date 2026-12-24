import { useHydrated } from '../../../../hooks/useHydrated'
import { useLocation } from 'react-router-dom'
import { mediaFor } from '../../../../utils/templateMedia'
import { useVideoFrameReady } from '../../../../hooks/useVideoFrameReady'
import { useTemplateUses } from '../../../../api/templateUses'
import { useT } from '../../../../i18n/runtime'

import { Image } from '../../../../components/Image'
import { templatePath } from '../../../../../../src/showcase-routes'
import {
  memo,
  useEffect,
  useRef,
  type Dispatch,
  type SetStateAction,
} from 'react'
import { Link } from 'react-aria-components'
import { uses, formatDuration, type Template } from '../../../../api/showcase'
import { TemplateMetadataIcon } from '../../../../components/TemplateMetadataIcon'

interface TemplateCardProps {
  template: Template
  wideCovers: ReadonlySet<string>
  setWideCovers: Dispatch<SetStateAction<ReadonlySet<string>>>
  setFocusedTemplate: (id: number | undefined) => void
  activeVideo: number | undefined
  setActiveVideo: (id: number | undefined) => void
  eager: boolean
  suffix: string
  standalone?: boolean
  position: number
  returnTo: string
}
export const TemplateCard = memo(function TemplateCard({
  template,
  position,
  wideCovers,
  setWideCovers,
  setFocusedTemplate,
  activeVideo,
  setActiveVideo,
  eager,
  suffix,
  returnTo,
  standalone = false,
}: TemplateCardProps) {
  const tr = useT()
  const location = useLocation()
  const applyNum = useTemplateUses(template.id, template.apply_num)

  const hydrated = useHydrated()
  const { cover, video } = mediaFor(template, hydrated)
  const videoRef = useRef<HTMLVideoElement>(null)
  const active = activeVideo === template.id
  const previewPlaying = useVideoFrameReady(
    videoRef,
    active ? video : undefined
  )

  useEffect(() => {
    const player = videoRef.current
    if (!player || !active) return
    void player.play().catch(() => {})
    return () => {
      player.pause()
    }
  }, [active, video])

  return (
    <article
      key={template.id}
      data-template-id={template.id}
      className="showcase-card"
      data-wide={wideCovers.has(cover) || undefined}
      onFocusCapture={() => setFocusedTemplate(template.id)}
      onBlurCapture={(event) => {
        if (
          event.relatedTarget &&
          !event.currentTarget.contains(event.relatedTarget)
        ) {
          setFocusedTemplate(undefined)
        }
      }}
      onPointerEnter={(event) => {
        if (
          video &&
          event.pointerType === 'mouse' &&
          window.matchMedia('(any-hover: hover)').matches
        ) {
          setActiveVideo(template.id)
        }
      }}
      onPointerLeave={() => setActiveVideo(undefined)}
    >
      <Link
        href={`${template.path ?? templatePath(template.id, template.title)}${suffix}`}
        routerOptions={{
          state: {
            fromList: !standalone,
            cardPosition: position,
            analyticsSource: location.pathname,
            template,
            returnTo: returnTo,
          },
          preventScrollReset: true,
        }}
        onPress={() => setActiveVideo(undefined)}
      >
        <div className="showcase-cover">
          <Image
            src={cover}
            alt=""
            loading={eager ? 'eager' : 'lazy'}
            decoding="async"
            onLoad={({ currentTarget: image }) => {
              if (image.naturalWidth / image.naturalHeight > 1.3) {
                setWideCovers((previous) =>
                  previous.has(cover) ? previous : new Set([...previous, cover])
                )
              }
            }}
          />
          {video && active && (
            <video
              ref={videoRef}
              src={video}
              data-visible={active && previewPlaying ? 'true' : undefined}
              preload="none"
              muted
              playsInline
              loop
              onError={() => setActiveVideo(undefined)}
            />
          )}
          <div className="showcase-card-meta">
            <span>
              <TemplateMetadataIcon kind="uses" />
              <span aria-hidden="true">{uses(applyNum)}</span>
              <span className="showcase-sr-only">
                {tr('showcase.templateCard.other', {
                  applyNum,
                })}
              </span>
            </span>
            {template.duration && template.duration > 0 ? (
              <span>
                <TemplateMetadataIcon kind="playDuration" />
                <span className="showcase-sr-only">
                  {tr('showcase.text.duration')}
                </span>
                {formatDuration(template.duration)}
              </span>
            ) : null}
          </div>
        </div>
        <span className="showcase-title" title={template.title}>
          {template.title}
        </span>
      </Link>
    </article>
  )
})
