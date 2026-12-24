import { useHydrated } from '../../../../hooks/useHydrated'
import { mediaFor } from '../../../../utils/templateMedia'
import { useEffect, useRef, useState } from 'react'
import { useT } from '../../../../i18n/runtime'
import { useVideoFrameReady } from '../../../../hooks/useVideoFrameReady'
import { usePreviewDebug } from '../../../../hooks/usePreviewDebug'
import { type Template } from '../../../../api/showcase'
import EmptyResult from '../../../../components/EmptyResult'
import { ContentIcon } from '../../../../components/ContentIcon'
import { ButtonInline } from '../../../../components/ButtonInline'
import type { TemplateDetailProblem } from '../../hooks/useTemplateDetailResource'

export function TemplateMediaPreview({
  summary,
  seed,
  templateId,
  interactive,
  loading,
  problem,
}: {
  summary?: Template
  seed?: Template
  templateId: string
  interactive: boolean
  loading: boolean
  problem?: TemplateDetailProblem
}) {
  const tr = useT()
  const hydrated = useHydrated()
  const videoRef = useRef<HTMLVideoElement>(null)
  const [videoFailure, setVideoFailure] = useState<'error' | 'timeout'>()
  const videoError = Boolean(videoFailure)
  const previewDebug = usePreviewDebug()
  const [videoAttempt, setVideoAttempt] = useState(0)
  const [retryRealVideo, setRetryRealVideo] = useState(false)
  const videoDebug = retryRealVideo ? 'off' : previewDebug
  const [mediaReady, setMediaReady] = useState(false)
  const media = summary ? mediaFor(summary, hydrated) : { cover: '', video: '' }
  const cover =
    media.cover ||
    (seed?.id === Number(templateId) ? mediaFor(seed, hydrated).cover : '')
  const video = media.video
  const [autoplayBlockedSource, setAutoplayBlockedSource] = useState<string>()
  const videoFrameReady = useVideoFrameReady(
    videoRef,
    interactive && video && !videoFailure && videoDebug === 'off'
      ? `${video}:${videoAttempt}`
      : undefined
  )
  const [coverError, setCoverError] = useState(false)
  const imageRef = useRef<HTMLImageElement>(null)
  useEffect(() => setCoverError(false), [cover])

  useEffect(() => {
    setVideoFailure(undefined)
    // Cached images can finish before React attaches onLoad or before the
    // seeded video is replaced by a photo. Read their native ready state too.
    const image = imageRef.current
    setMediaReady(!video && Boolean(image?.complete))
    if (!video && image?.complete && !image.naturalWidth) setCoverError(true)
    setRetryRealVideo(false)
  }, [previewDebug, video, cover])
  useEffect(() => {
    if (
      !interactive ||
      !video ||
      videoFailure ||
      (mediaReady && videoDebug === 'off')
    )
      return
    const timer = window.setTimeout(
      () => {
        videoRef.current?.pause()
        setVideoFailure(videoDebug === 'error' ? 'error' : 'timeout')
      },
      videoDebug === 'error' ? 500 : videoDebug === 'timeout' ? 1000 : 30000
    )
    return () => window.clearTimeout(timer)
  }, [interactive, video, videoFailure, mediaReady, videoDebug])
  useEffect(() => {
    const player = videoRef.current
    if (!interactive || !player || videoDebug !== 'off') return
    let cancelled = false
    player.muted = false
    void player.play().catch((error: unknown) => {
      // A blocked autoplay must expose the native play control, not stay
      // underneath the loading cover indefinitely.
      if (
        !cancelled &&
        error instanceof DOMException &&
        error.name === 'NotAllowedError'
      ) {
        setAutoplayBlockedSource(`${video}:${videoAttempt}`)
        if (player.readyState >= player.HAVE_CURRENT_DATA) setMediaReady(true)
      }
    })
    return () => {
      cancelled = true
      player.pause()
    }
  }, [interactive, video, videoDebug, videoAttempt])
  const previewLoading =
    !problem &&
    !videoError &&
    !mediaReady &&
    (loading || !!video || (!!cover && !coverError))
  return (
    <div className="showcase-media" aria-busy={previewLoading}>
      {video && !videoError && cover && !coverError && (
        <img
          className="showcase-preview-cover"
          decoding="sync"
          fetchPriority="high"
          src={cover}
          alt=""
          onError={() => setCoverError(true)}
        />
      )}
      {video && !videoError ? (
        <video
          key={videoAttempt}
          ref={videoRef}
          className={
            !videoFrameReady &&
            !(
              autoplayBlockedSource === `${video}:${videoAttempt}` && mediaReady
            )
              ? 'showcase-video-loading'
              : undefined
          }
          src={interactive && videoDebug === 'off' ? video : undefined}
          autoPlay
          muted={false}
          playsInline
          controls
          onCanPlay={() => setMediaReady(true)}
          onPlaying={() => setMediaReady(true)}
          onTimeUpdate={({ currentTarget: player }) => {
            if (
              !player.paused &&
              player.readyState >= player.HAVE_FUTURE_DATA
            ) {
              setMediaReady(true)
            }
          }}
          onWaiting={() => setMediaReady(false)}
          onError={() => {
            if (videoDebug === 'off') setVideoFailure('error')
          }}
        />
      ) : cover && !coverError ? (
        <img
          ref={imageRef}
          src={cover}
          alt=""
          onLoad={() => setMediaReady(true)}
          onError={() => {
            setCoverError(true)
            setMediaReady(true)
          }}
        />
      ) : !loading && !problem && !videoFailure ? (
        <EmptyResult
          className="showcase-media-empty"
          icon={<ContentIcon kind="templates" />}
          title={tr('showcase.preview.unavailable')}
        />
      ) : null}
      {interactive && videoFailure && (
        <div
          className="showcase-preview-loading showcase-preview-failure"
          role="status"
        >
          <strong>{tr('showcase.preview.loadFailed')}</strong>
          <div className="showcase-preview-failure-actions">
            <span>{tr('showcase.preview.loadFailureDescription')}</span>
            <ButtonInline
              className="showcase-preview-retry"
              onPress={() => {
                setMediaReady(false)
                setVideoFailure(undefined)
                setRetryRealVideo(true)
                setVideoAttempt((attempt) => attempt + 1)
              }}
            >
              {tr('common.actions.retry')}
            </ButtonInline>
          </div>
        </div>
      )}
      {interactive && previewLoading && (
        <div className="showcase-preview-loading" role="status">
          <span className="showcase-preview-spinner" aria-hidden="true" />
          {tr('showcase.text.loadingPreview')}
        </div>
      )}
    </div>
  )
}
