import { useState, type ReactNode } from 'react'
import { translate as tr, useT } from '../../../../i18n/runtime'
import type { ComponentProps } from 'react'
import { DropZone } from 'react-aria-components'
import { UploadPrompt } from '../UploadPrompt'
import { UploadedFileCard } from './UploadedFileCard'
import { ImageCropDialog } from '../ImageCropDialog'
import './styles.css'

// Keep cropping unavailable across all upload fields until it is re-enabled.
const imageCroppingEnabled = false

type CardProps = ComponentProps<typeof UploadedFileCard>
export function FileUpload({
  label,
  actionLabel,
  kind,
  file,
  url,
  acceptedFileTypes,
  busy,
  progress,
  error,
  onFiles,
  onRemove,
  className = '',
  cardClassName = '',
  subject,
  description,
  browseLabel,
  reading = false,
  disabled = false,
  allowsMultiple = false,
  onDrop,
  cropPreset,
}: Omit<CardProps, 'className' | 'onCrop'> & {
  cropPreset?: 'collection-banner' | 'collection-detail-banner'
  className?: string
  cardClassName?: string
  subject: string
  description: ReactNode
  browseLabel: string
  reading?: boolean
  disabled?: boolean
  onDrop: ComponentProps<typeof DropZone>['onDrop']
}) {
  const tr = useT()

  const [cropping, setCropping] = useState(false)
  const selected = !!(file || url)
  return (
    <DropZone
      className={`${selected ? 'admin-upload-selected' : 'admin-upload-dropzone'} ${className}`}
      aria-label={tr('common.files.uploadLabel', { label: label })}
      isDisabled={busy || reading || disabled}
      onDrop={onDrop}
    >
      {selected ? (
        <UploadedFileCard
          label={label}
          actionLabel={actionLabel}
          kind={kind}
          file={file}
          url={url}
          acceptedFileTypes={acceptedFileTypes}
          busy={busy || reading || disabled}
          progress={progress}
          error={error}
          onFiles={onFiles}
          onRemove={onRemove}
          onCrop={
            imageCroppingEnabled && kind === 'image'
              ? () => setCropping(true)
              : undefined
          }
          className={cardClassName}
          allowsMultiple={allowsMultiple}
        />
      ) : (
        <UploadPrompt
          subject={subject}
          description={description}
          acceptedFileTypes={acceptedFileTypes}
          isDisabled={busy || reading || disabled}
          reading={reading}
          browseLabel={browseLabel}
          allowsMultiple={allowsMultiple}
          onSelect={(files) => {
            if (files) onFiles(Array.from(files))
          }}
        />
      )}
      {cropping && selected && kind === 'image' && (
        <ImageCropDialog
          file={file}
          url={url}
          label={label}
          preset={cropPreset}
          onClose={() => setCropping(false)}
          onApply={(cropped) => {
            onFiles([cropped])
            setCropping(false)
          }}
        />
      )}
      {!selected && error && (
        <p className="template-file-error" role="alert">
          {error}
        </p>
      )}
    </DropZone>
  )
}
