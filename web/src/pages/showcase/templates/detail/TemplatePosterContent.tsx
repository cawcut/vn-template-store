import { useEffect, useRef, useState } from 'react'
import { Button, Dialog, Heading } from 'react-aria-components'
import { ArrowLeft, Download, X } from 'lucide-react'
import { QRCodeSVG } from 'qrcode.react'
import { Icon } from '../../../../components/Icon'
import { Button as ActionButton } from '../../../../components/Button'
import { SkeletonBlock, SkeletonLoader } from '../../../../components/Skeleton'
import { useT } from '../../../../i18n/runtime'
import { mediaFor } from '../../../../utils/templateMedia'
import { createTemplatePoster } from '../../../../utils/templatePoster'
import {
  formatDuration,
  type TemplateDetail,
  type StoreProfile,
} from '../../../../api/showcase'
import storeDefaultLogo from '../../../../assets/image/vn-logo.png'
import { imageSource } from '../../../../components/Image/cache'
import { useShowcase } from '../../layout/ShowcaseContext'
import { usePublicResource } from '../../hooks/usePublicResource'
import './TemplatePosterContent.css'

export function TemplatePosterContent({
  detail,
  onBack,
}: {
  detail: TemplateDetail
  onBack: () => void
}) {
  const tr = useT()
  const context = useShowcase()
  const profile = usePublicResource<StoreProfile>('store', true)
  const profileReady = Boolean(profile.data)
  const profileFailed = Boolean(profile.error)
  const store =
    context?.store ??
    profile.data?.store_name ??
    tr('showcase.templateDetailPage.vNTemplateStore')
  const cover = mediaFor(detail).cover
  const logo = imageSource(profile.data?.logo || storeDefaultLogo)
  const qr = useRef<HTMLDivElement>(null)
  const [attempt, setAttempt] = useState(0)
  const [result, setResult] = useState<{
    src?: string
    blob?: Blob
    error?: boolean
  }>({})
  const [downloaded, setDownloaded] = useState(false)
  const saveStep = tr('showcase.poster.saveStep')
  const scanStep = tr('showcase.poster.scanStep')
  const footage =
    detail.clips > 0
      ? tr('showcase.templateDetailPage.other', { clips: detail.clips })
      : ''
  const duration =
    detail.duration && detail.duration > 0
      ? formatDuration(detail.duration)
      : ''
  useEffect(() => {
    if (!profileReady) {
      setResult(profileFailed ? { error: true } : {})
      return
    }
    const svg = qr.current?.querySelector('svg')
    if (!svg) return
    const controller = new AbortController()
    const timeout = window.setTimeout(() => controller.abort(), 20000)
    let source = ''
    let active = true
    setResult({})
    setDownloaded(false)
    void createTemplatePoster({
      cover,
      title: detail.title,
      store,
      logo,
      metadata: [duration, footage].filter(Boolean),
      instructions: [saveStep, scanStep],
      qr: svg,
      signal: controller.signal,
    })
      .then((blob) => {
        if (!active) return
        source = URL.createObjectURL(blob)
        setResult({ src: source, blob })
      })
      .catch(() => {
        if (active) setResult({ error: true })
      })
      .finally(() => window.clearTimeout(timeout))
    return () => {
      active = false
      window.clearTimeout(timeout)
      controller.abort()
      if (source) URL.revokeObjectURL(source)
    }
  }, [
    profileReady,
    profileFailed,
    cover,
    detail.title,
    store,
    logo,
    duration,
    footage,
    saveStep,
    scanStep,
    attempt,
  ])
  function download() {
    if (!result.blob) return
    const source = URL.createObjectURL(result.blob)
    const link = document.createElement('a')
    link.href = source
    link.download = `vn-template-${detail.id}-poster.png`
    document.body.appendChild(link)
    link.click()
    link.remove()
    window.setTimeout(() => URL.revokeObjectURL(source), 60000)
    setDownloaded(true)
  }
  return (
    <Dialog className="template-share-dialog template-poster-dialog">
      {({ close }) => (
        <>
          <div className="template-share-handle" aria-hidden="true" />
          <div className="template-share-heading">
            <Button
              className="template-share-close"
              aria-label={tr('showcase.poster.backToSharing')}
              onPress={onBack}
            >
              <Icon
                icon={ArrowLeft}
                size="var(--space-20)"
                color="currentColor"
              />
            </Button>
            <Heading slot="title">{tr('showcase.poster.title')}</Heading>
            <Button
              className="template-share-close"
              aria-label={tr('showcase.preview.closeSharing')}
              onPress={close}
            >
              <Icon icon={X} size="var(--space-20)" color="currentColor" />
            </Button>
          </div>
          <p className="template-poster-description">
            {tr('showcase.poster.description')}
          </p>
          <div
            className="template-poster-preview"
            aria-busy={!result.src && !result.error}
          >
            {result.src ? (
              <img
                className="template-poster-image"
                src={result.src}
                alt={tr('showcase.poster.imageAlt', { title: detail.title })}
              />
            ) : result.error ? (
              <div className="template-poster-error" role="alert">
                <p>{tr('showcase.poster.failed')}</p>
                <ActionButton
                  variant="secondary"
                  onPress={() => {
                    if (profileFailed) profile.retry()
                    setAttempt((value) => value + 1)
                  }}
                >
                  {tr('common.actions.tryAgain')}
                </ActionButton>
              </div>
            ) : (
              <SkeletonLoader
                className="template-poster-loading"
                role="status"
                aria-label={tr('showcase.poster.creating')}
              >
                <SkeletonBlock width="100%" height="100%" />
              </SkeletonLoader>
            )}
          </div>
          <ActionButton
            className="template-poster-download"
            isDisabled={!result.src}
            onPress={download}
          >
            <Icon icon={Download} size="var(--space-16)" color="currentColor" />
            {tr('showcase.poster.download')}
          </ActionButton>
          <p className="template-poster-help" role="status">
            {downloaded
              ? tr('showcase.poster.downloadRequested')
              : tr('showcase.poster.saveHint')}
          </p>
          <div className="template-poster-qr" ref={qr} aria-hidden="true">
            <QRCodeSVG value={detail.app_link} size={196} marginSize={2} />
          </div>
        </>
      )}
    </Dialog>
  )
}
