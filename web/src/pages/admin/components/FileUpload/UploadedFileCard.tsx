import { translate as tr, useT } from '../../../../i18n/runtime'
import { previewSource } from '../../../../utils/mediaSource'
import { useFileDetails } from '../UploadPrompt/useFileDetails'
import { Crop, File as FileIcon, X } from 'lucide-react'
import { Button as IconButton } from '../../../../components/Button'
import { Icon } from '../../../../components/Icon'
import { Tooltip } from '../../../../components/Tooltip'
import { ButtonInline } from '../../../../components/ButtonInline'
import { Image } from '../../../../components/Image'
import { Image as ImageIcon, Video } from 'lucide-react'
import { ImagePreview } from '../../../../components/ImagePreview'
import { useEffect, useState } from 'react'
import {
  Button,
  Dialog,
  FileTrigger,
  Modal,
  ModalOverlay,
  TooltipTrigger,
} from 'react-aria-components'
import { formatFileSize } from './fileUtils'
import { LoaderBar } from '../../../../components/LoaderBar'

function MediaPreview({
  file,
  url = '',
  label,
  kind,
}: {
  file?: File | null
  url?: string
  label: string
  kind: 'image' | 'video'
}) {
  const tr = useT()

  const [localUrl, setLocalUrl] = useState('')
  const [failed, setFailed] = useState(false)
  const [open, setOpen] = useState(false)
  const [ready, setReady] = useState(false)
  useEffect(() => {
    setFailed(false)
    setReady(false)
    if (!file) return
    const next = URL.createObjectURL(file)
    setLocalUrl(next)
    setFailed(false)
    return () => URL.revokeObjectURL(next)
  }, [file, url])
  const source = file ? localUrl : url
  const placeholder = (
    <Icon icon={kind === 'video' ? Video : ImageIcon} size={24} />
  )
  if (failed || !source)
    return (
      <Image
        className="template-file-media"
        alt={label}
        fallback={placeholder}
      />
    )
  return kind === 'image' ? (
    <ImagePreview
      key={source}
      src={source}
      alt={label}
      fallback={placeholder}
      onError={() => setFailed(true)}
    />
  ) : (
    <>
      <Button
        className="uploaded-video-trigger"
        aria-label={tr('common.media.previewAlt', { alt: label })}
        onPress={() => setOpen(true)}
      >
        {!ready && (
          <Image
            className="template-file-media uploaded-video-placeholder"
            alt={label}
            fallback={placeholder}
          />
        )}
        <video
          onLoadedData={() => setReady(true)}
          style={{ visibility: ready ? 'visible' : 'hidden' }}
          className="template-file-media"
          src={source}
          muted
          playsInline
          preload="metadata"
          onError={() => setFailed(true)}
        />
      </Button>
      <ModalOverlay
        className="uploaded-video-overlay"
        isOpen={open}
        onOpenChange={setOpen}
        isDismissable
      >
        <Modal className="uploaded-video-modal">
          <Dialog aria-label={label}>
            <IconButton
              variant="tertiary"
              tone="neutral"
              aria-label={tr('common.actions.close')}
              onPress={() => setOpen(false)}
            >
              <Icon icon={X} />
            </IconButton>
            <video src={source} controls autoPlay playsInline />
          </Dialog>
        </Modal>
      </ModalOverlay>
    </>
  )
}
export function UploadedFileCard({
  label,
  actionLabel = label,
  kind,
  file,
  url = '',
  acceptedFileTypes,
  busy,
  progress,
  error,
  onFiles,
  onRemove,
  onCrop,
  className = '',
  allowsMultiple = false,
}: {
  label: string
  actionLabel?: string
  kind: 'file' | 'image' | 'video'
  file?: File | null
  url?: string
  acceptedFileTypes: string[]
  busy: boolean
  progress?: number
  error?: string
  onFiles: (files: File[]) => void
  onRemove: () => void
  onCrop?: () => void
  className?: string
  allowsMultiple?: boolean
}) {
  const tr = useT()

  url =
    typeof window === 'undefined'
      ? url
      : previewSource(url, window.location.href, import.meta.env.DEV)
  const details = useFileDetails(file, url, kind)
  const uploading = progress !== undefined && progress < 100 && !error
  return (
    <section className={`template-file-card ${className}`} aria-label={label}>
      <div
        className="uploaded-file-thumbnail"
        aria-busy={uploading || undefined}
      >
        {kind === 'file' ? (
          <div className="uploaded-file-icon" role="img" aria-label={label}>
            <Icon icon={FileIcon} size={32} color="inherit" />
          </div>
        ) : (
          <MediaPreview file={file} url={url} label={label} kind={kind} />
        )}
        {kind === 'image' && onCrop && (file || url) && (
          <TooltipTrigger delay={300}>
            <IconButton
              className="uploaded-file-crop"
              variant="secondary"
              tone="neutral"
              size="small"
              isDisabled={busy || uploading}
              onPress={onCrop}
              aria-label={tr('admin.imageCrop.cropLabel', {
                label: actionLabel,
              })}
            >
              <Icon icon={Crop} size={14} color="inherit" />
            </IconButton>
            <Tooltip>{tr('admin.imageCrop.cropHelp')}</Tooltip>
          </TooltipTrigger>
        )}
        {uploading && (
          <div
            className="uploaded-file-upload-mask"
            aria-label={tr('admin.uploadedFileCard.labelUploadProgress', {
              label,
            })}
          >
            <LoaderBar isLoading />
          </div>
        )}
      </div>
      <div className="template-file-info">
        <div className="template-file-actions">
          <FileTrigger
            acceptedFileTypes={acceptedFileTypes}
            allowsMultiple={allowsMultiple}
            onSelect={(files) => {
              if (files) onFiles(Array.from(files))
            }}
          >
            <ButtonInline
              isDisabled={busy}
              aria-label={tr('admin.uploadedFileCard.changeActionLabel', {
                actionLabel,
              })}
            >
              {tr('admin.uploadedFileCard.change')}
            </ButtonInline>
          </FileTrigger>
          <ButtonInline
            tone="destructive"
            isDisabled={busy}
            aria-label={tr('admin.uploadedFileCard.removeActionLabel', {
              actionLabel,
            })}
            onPress={onRemove}
          >
            {tr('common.actions.remove')}
          </ButtonInline>
        </div>
        <span className="uploaded-file-details">
          {[
            details.format,
            details.size !== undefined ? formatFileSize(details.size) : null,
            details.pixels,
          ]
            .filter(Boolean)
            .join(' · ')}
        </span>
      </div>
      {error && (
        <div className="template-file-error" role="alert">
          {error}
        </div>
      )}
    </section>
  )
}
