import { useEffect, useId, useRef, useState } from 'react'
import type { Area, MediaSize } from 'react-easy-crop'
import {
  Dialog,
  Modal,
  ModalOverlay,
  Radio,
  RadioGroup,
} from 'react-aria-components'
import { Mouse, MousePointer2, X } from 'lucide-react'
import { Button } from '../../../../components/Button'
import { Icon } from '../../../../components/Icon'
import { LoaderBar } from '../../../../components/LoaderBar'
import { previewSource } from '../../../../utils/mediaSource'
import { useT } from '../../../../i18n/runtime'
import { cropImage } from './cropImage'
import { FixedCropper } from './FixedCropper'
import '../admin-modal.css'
import './styles.css'

export function ImageCropDialog({
  file,
  url = '',
  label,
  preset,
  onApply,
  onClose,
}: {
  file?: File | null
  url?: string
  label: string
  preset?: 'collection-banner' | 'collection-detail-banner'
  onApply: (file: File) => void
  onClose: () => void
}) {
  const tr = useT()
  const titleId = useId()
  const helpId = useId()
  const [source, setSource] = useState('')
  const sourceType = useRef(file?.type ?? '')
  const [loadFailed, setLoadFailed] = useState(false)
  const [error, setError] = useState('')
  const [media, setMedia] = useState<MediaSize>()
  const [area, setArea] = useState<Area>()
  const [zoom, setZoom] = useState(1)
  const [ratio, setRatio] = useState('original')
  const [resetVersion, setResetVersion] = useState(0)
  const [applying, setApplying] = useState(false)
  const locked = useRef(false)
  const mounted = useRef(false)
  useEffect(() => {
    mounted.current = true
    setSource('')
    setMedia(undefined)
    setArea(undefined)
    setLoadFailed(false)
    let active = true
    let objectUrl = ''
    const controller = new AbortController()
    void (async () => {
      try {
        let blob: Blob
        if (file) blob = file
        else {
          const response = await fetch(
            previewSource(url, window.location.href, import.meta.env.DEV),
            {
              signal: controller.signal,
              credentials: 'same-origin',
            }
          )
          if (!response.ok) throw new Error('Image could not be loaded')
          blob = await response.blob()
        }
        if (!active) return
        sourceType.current = blob.type
        objectUrl = URL.createObjectURL(blob)
        setSource(objectUrl)
      } catch {
        if (active) setLoadFailed(true)
      }
    })()
    return () => {
      mounted.current = false
      active = false
      controller.abort()
      if (objectUrl) URL.revokeObjectURL(objectUrl)
    }
  }, [file, url])
  const aspect =
    preset === 'collection-banner'
      ? 2
      : preset === 'collection-detail-banner'
        ? 9 / 2
        : ratio === 'original'
          ? undefined
          : Number(ratio)
  const ready =
    !!media && !!area && area.width > 0 && area.height > 0 && !loadFailed
  const changeRatio = (value: string) => {
    setRatio(value)
    setZoom(1)
    setArea(undefined)
    setResetVersion((version) => version + 1)
  }
  const apply = async () => {
    if (!ready || !area || locked.current) return
    locked.current = true
    setApplying(true)
    setError('')
    try {
      const result = await cropImage(
        source,
        area,
        file?.name ?? 'image',
        sourceType.current
      )
      if (mounted.current) onApply(result)
    } catch {
      if (mounted.current) setError(tr('admin.imageCrop.exportFailed'))
    } finally {
      locked.current = false
      if (mounted.current) setApplying(false)
    }
  }
  return (
    <ModalOverlay
      isOpen
      isDismissable={!applying}
      isKeyboardDismissDisabled={applying}
      onOpenChange={(open) => {
        if (!open && !locked.current) onClose()
      }}
      className="admin-modal-overlay image-crop-overlay"
    >
      <Modal className="admin-modal admin-modal-medium image-crop-modal">
        <Dialog
          className="admin-modal-dialog"
          aria-labelledby={titleId}
          aria-describedby={helpId}
          aria-busy={applying}
        >
          <header className="admin-modal-header">
            <h2 id={titleId}>{tr('common.actions.edit')}</h2>
            <Button
              variant="tertiary"
              tone="neutral"
              size="small"
              className="image-crop-close"
              aria-label={tr('common.actions.close')}
              isDisabled={applying}
              onPress={onClose}
            >
              <Icon icon={X} />
            </Button>
          </header>
          <div className="image-crop-body">
            <p id={helpId} className="image-crop-help">
              {tr('admin.imageCrop.help')}
            </p>
            {preset ? (
              <span className="image-crop-preset">
                {preset === 'collection-detail-banner'
                  ? tr('admin.imageCrop.detailBannerRatio')
                  : tr('admin.imageCrop.bannerRatio')}
              </span>
            ) : (
              <RadioGroup
                className="image-crop-ratios"
                aria-label={tr('admin.imageCrop.aspectRatio')}
                orientation="horizontal"
                value={ratio}
                onChange={changeRatio}
                isDisabled={!media || applying}
              >
                {[
                  ['original', tr('admin.imageCrop.original')],
                  [String(9 / 16), '9:16'],
                  [String(16 / 9), '16:9'],
                  ['1', '1:1'],
                  [String(4 / 5), '4:5'],
                  [String(3 / 4), '3:4'],
                  [String(4 / 3), '4:3'],
                ].map(([value, text]) => (
                  <Radio key={value} value={value} className="image-crop-ratio">
                    {text}
                  </Radio>
                ))}
              </RadioGroup>
            )}
            <div
              className="image-crop-stage"
              inert={applying}
              aria-busy={!media && !loadFailed}
            >
              {source && !loadFailed && (
                <FixedCropper
                  key={source}
                  source={source}
                  label={label}
                  aspect={aspect}
                  zoom={zoom}
                  onZoomChange={setZoom}
                  onAreaChange={setArea}
                  onMediaLoaded={setMedia}
                  onError={() => setLoadFailed(true)}
                  resetVersion={resetVersion}
                  disabled={applying}
                />
              )}
              {!media && !loadFailed && <LoaderBar isLoading />}
              {loadFailed && (
                <p role="alert">{tr('admin.imageCrop.loadFailed')}</p>
              )}
            </div>
            {!loadFailed && (
              <div className="image-crop-gesture-help">
                <span>
                  <Icon icon={Mouse} size={16} />
                  {tr('admin.imageCrop.scrollToZoom')}
                </span>
                <span>
                  <Icon icon={MousePointer2} size={16} />
                  {tr('admin.imageCrop.dragToMove')}
                </span>
              </div>
            )}
            {error && (
              <p className="image-crop-error" role="alert">
                {error}
              </p>
            )}
          </div>
          <footer className="image-crop-footer">
            <Button tone="neutral" isDisabled={applying} onPress={onClose}>
              {tr('common.actions.cancel')}
            </Button>
            <Button
              isDisabled={!ready || applying}
              isPending={applying}
              onPress={apply}
            >
              {tr('admin.imageCrop.apply')}
            </Button>
          </footer>
        </Dialog>
      </Modal>
    </ModalOverlay>
  )
}
