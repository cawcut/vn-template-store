import {
  templateUploadLimit,
  validateTemplateSize,
} from '../../api/imageUploadLimit'
import { LoadingDots } from '../../../../components/LoadingDots'
import { translate as tr, useT } from '../../../../i18n/runtime'
import { FieldLabel } from '../../../../components/FieldLabel'
import { FileUpload } from '../../components/FileUpload'
import { useRef, useState } from 'react'
import { showErrorToast } from '../../../../components/Toast/queue'
import {
  acceptedTypes,
  fileKinds,
  fileLabels,
  formatUploadLimit,
  identifyFile,
  type TemplateFileKind,
  type TemplateFiles,
} from './templateFiles'
import './template-upload.css'

export function TemplateFilePicker({
  files,
  maxBytes,
  onChange,
  busy,
  progress,
  errors,
  onPendingChange,
  required = ['vnt', 'cover'],
  kinds = fileKinds,
  urls = {},
  isPhoto = false,
  isAI = false,
}: {
  isAI?: boolean
  isPhoto?: boolean
  files: TemplateFiles
  maxBytes: number | null
  onChange: (kind: TemplateFileKind, file: File | null) => void
  busy: boolean
  progress: Partial<Record<TemplateFileKind, number>>
  errors: Partial<Record<TemplateFileKind, string>>
  onPendingChange: (pending: boolean) => void
  required?: TemplateFileKind[]
  kinds?: TemplateFileKind[]
  urls?: Partial<Record<TemplateFileKind, string>>
}) {
  const tr = useT()

  const labels = {
    ...fileLabels,
    vnt: isAI
      ? tr('admin.templateFilePicker.aiZIPFile')
      : isPhoto
        ? tr('admin.templateFilePicker.flowFile')
        : fileLabels.vnt,
  }

  const [reading, setReading] = useState(false)
  const readingRef = useRef(false)
  function accept(incoming: File[], target?: TemplateFileKind) {
    if (busy || !maxBytes) return
    const selected = new Set<TemplateFileKind>()
    for (const file of incoming) {
      const kind = /\.zip$/i.test(file.name)
        ? isAI
          ? 'vnt'
          : null
        : identifyFile(file)
      if (kind && !validateTemplateSize(file, kind)) continue
      if (
        !kind ||
        !kinds.includes(kind) ||
        (kind === 'vnt' && isAI && !/\.zip$/i.test(file.name)) ||
        (kind === 'vnt' && isPhoto && !/\.flow$/i.test(file.name)) ||
        (target && kind !== target) ||
        !file.size ||
        selected.has(kind)
      )
        continue
      selected.add(kind)
      onChange(kind, file)
    }
  }
  return (
    <div className="template-file-picker">
      {kinds.map((kind) => (
        <section
          key={kind}
          className="template-file-field"
          aria-label={labels[kind]}
        >
          <FieldLabel isStatic isRequired={required.includes(kind)}>
            {labels[kind]}
          </FieldLabel>
          <FileUpload
            label={labels[kind]}
            actionLabel={labels[kind].toLowerCase()}
            kind={
              kind === 'vnt' ? 'file' : kind === 'cover' ? 'image' : 'video'
            }
            file={files[kind]}
            url={urls[kind]}
            acceptedFileTypes={
              kind === 'vnt' && isAI
                ? ['.zip']
                : kind === 'vnt' && isPhoto
                  ? ['.flow']
                  : acceptedTypes[kind]
            }
            busy={busy}
            reading={reading}
            disabled={!maxBytes}
            className="template-file-dropzone"
            cardClassName={`template-file-card-${kind}`}
            progress={progress[kind]}
            error={errors[kind]}
            subject={
              kind === 'vnt'
                ? isAI
                  ? tr('admin.templateFilePicker.anAIZIPFile')
                  : isPhoto
                    ? tr('admin.templateFilePicker.aFlowFile')
                    : tr('admin.templateFilePicker.aVNTFile')
                : kind === 'cover'
                  ? tr('admin.templateFilePicker.anImage')
                  : tr('admin.templateFilePicker.aVideo')
            }
            description={
              !maxBytes ? (
                <LoadingDots />
              ) : (
                tr(
                  'admin.templateFilePicker.supportsVNTKindCoverImagesVideosOneFileOnlyLoadingUploadSettings',
                  {
                    vNTKindCoverImagesVideos:
                      kind === 'vnt'
                        ? isAI
                          ? '.zip'
                          : isPhoto
                            ? '.flow'
                            : tr('admin.templateFilePicker.vNT')
                        : kind === 'cover'
                          ? 'images'
                          : 'videos',
                    loadingUploadSettings: maxBytes
                      ? `, max ${formatUploadLimit(templateUploadLimit(kind, isPhoto))}.`
                      : '',
                  }
                )
              )
            }
            browseLabel={tr('admin.templateFilePicker.browseFileLabelsKind', {
              fileLabelsKind: labels[kind],
            })}
            allowsMultiple
            onFiles={(incoming) => accept(incoming, kind)}
            onRemove={() => {
              if (!busy) onChange(kind, null)
            }}
            onDrop={async (event) => {
              if (busy || readingRef.current || !maxBytes) return
              readingRef.current = true
              setReading(true)
              onPendingChange(true)
              try {
                const incoming = await Promise.all(
                  event.items
                    .filter((item) => item.kind === 'file')
                    .map((item) => item.getFile())
                )
                if (incoming.length) accept(incoming)
              } catch (cause) {
                showErrorToast(cause)
              } finally {
                readingRef.current = false
                setReading(false)
                onPendingChange(false)
              }
            }}
          />
        </section>
      ))}
    </div>
  )
}
