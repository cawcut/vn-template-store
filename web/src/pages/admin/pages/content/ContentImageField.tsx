import { imageUploadLimit, validateImageSize } from '../../api/imageUploadLimit'
import { LoadingDots } from '../../../../components/LoadingDots'
import { translate as tr, useT } from '../../../../i18n/runtime'
import { FileUpload } from '../../components/FileUpload'
import { FieldLabel } from '../../../../components/FieldLabel'
import { useEffect, useId, useRef, useState } from 'react'
import { ButtonInline } from '../../../../components/ButtonInline'
import { formatUploadLimit, identifyFile } from '../templates/templateFiles'
import { adminApi } from '../../api/client'
import { uploadFile } from '../../api/uploads'
import { showErrorToast } from '../../../../components/Toast/queue'
import '../templates/template-upload.css'
import './content.css'

export interface ImageDraft {
  id: string | null
  url: string
  file: File | null
}
export const imageDraft = (id?: string | null, url = ''): ImageDraft => ({
  id: id ?? null,
  url,
  file: null,
})
export function useImageUploads() {
  const [maxBytes, setMaxBytes] = useState<number | null>(null)
  const [error, setError] = useState(false)
  const [progress, setProgress] = useState<Record<string, number>>({})
  const mounted = useRef(true)
  const settingsRequest = useRef<AbortController | null>(null)
  const cached = useRef(new WeakMap<File, string>())
  const load = () => {
    settingsRequest.current?.abort()
    const controller = new AbortController()
    settingsRequest.current = controller
    setError(false)
    void adminApi<{ max_upload_bytes: number }>('/uploads/limits', {
      signal: controller.signal,
    })
      .then((data) => {
        if (!controller.signal.aborted) setMaxBytes(data.max_upload_bytes)
      })
      .catch(() => {
        if (!controller.signal.aborted) setError(true)
      })
  }
  useEffect(() => {
    mounted.current = true
    load()
    return () => {
      mounted.current = false
      settingsRequest.current?.abort()
    }
  }, [])
  const resolve = async (key: string, draft: ImageDraft) => {
    if (!draft.file) return draft.id
    if (!validateImageSize(draft.file))
      throw new Error(tr('admin.imageUploadLimit.tooLarge'))
    const existing = cached.current.get(draft.file)
    if (existing) return existing
    const id = await uploadFile('cover', draft.file, (value) => {
      if (mounted.current) setProgress((p) => ({ ...p, [key]: value }))
    })
    cached.current.set(draft.file, id)
    return id
  }
  return { maxBytes, progress, resolve, error }
}
export function ContentImageField({
  label,
  description,
  showUploadHelp = true,
  value,
  onChange,
  busy,
  maxBytes,
  progress,
  onReadingChange,
  preview = 'square',
  cropPreset,
}: {
  label: string
  description?: string
  showUploadHelp?: boolean
  preview?: 'square' | 'wide'
  cropPreset?: 'collection-banner' | 'collection-detail-banner'
  value: ImageDraft
  onChange: (draft: ImageDraft) => void
  busy: boolean
  maxBytes: number | null
  progress?: number
  onReadingChange?: (reading: boolean) => void
}) {
  const tr = useT()
  maxBytes = imageUploadLimit(maxBytes)

  const labelId = useId()
  const [error, setError] = useState('')
  const [reading, setReading] = useState(false)
  const [candidates, setCandidates] = useState<File[]>([])
  const choosing = useRef(false)
  const generation = useRef(0)
  useEffect(
    () => () => {
      generation.current++
    },
    []
  )
  const choose = (file: File) => {
    if ((busy && !choosing.current) || !maxBytes) return
    if (!validateImageSize(file)) {
      setError(tr('admin.imageUploadLimit.tooLarge'))
      return
    }
    if (identifyFile(file) !== 'cover' || !file.size || file.size > maxBytes) {
      setError(
        tr('admin.contentImageField.chooseANonEmptyImageWithinTheUploadLimit')
      )
      return
    }
    setError('')
    choosing.current = false
    setCandidates([])
    onReadingChange?.(false)
    onChange({ id: null, url: '', file })
  }
  const receive = (files: File[]) => {
    if (files.length > 1) {
      choosing.current = true
      setCandidates(files)
      onReadingChange?.(true)
    } else if (files[0]) choose(files[0])
  }
  return (
    <div className="content-image-field" role="group" aria-labelledby={labelId}>
      <FieldLabel
        id={labelId}
        isStatic
        className="content-image-label"
        description={
          <>
            {description && <>{description} </>}
            {showUploadHelp &&
              tr('common.files.imageHelp', {
                hasLimit: maxBytes ? 'yes' : 'no',
                limit: maxBytes ? formatUploadLimit(maxBytes) : '',
              })}
          </>
        }
      >
        {label}
      </FieldLabel>
      <div className="content-image-control">
        <FileUpload
          label={label}
          kind="image"
          cropPreset={cropPreset}
          file={value.file}
          url={value.url}
          acceptedFileTypes={['image/*']}
          busy={busy}
          reading={reading}
          disabled={!maxBytes}
          className={`content-image-dropzone content-image-upload-${preview}`}
          progress={progress}
          error={error}
          subject={tr('admin.contentImageField.anImage')}
          description={
            maxBytes ? (
              tr(
                'admin.contentImageField.supportsImagesOneImageOnlyLoadingUploadSettings',
                {
                  loadingUploadSettings: maxBytes
                    ? `, max ${formatUploadLimit(maxBytes)}.`
                    : '',
                }
              )
            ) : (
              <LoadingDots />
            )
          }
          browseLabel={tr('admin.contentImageField.chooseImage')}
          allowsMultiple
          onFiles={receive}
          onRemove={() => {
            setError('')
            onChange(imageDraft())
          }}
          onDrop={async (event) => {
            const files = event.items.filter((item) => item.kind === 'file')
            if (!files.length || busy || reading || !maxBytes) return
            const request = ++generation.current
            setReading(true)
            onReadingChange?.(true)
            try {
              const incoming = await Promise.all(
                files.map((file) => file.getFile())
              )
              if (request === generation.current) receive(incoming)
            } catch (cause) {
              showErrorToast(cause)
            } finally {
              if (request === generation.current) {
                setReading(false)
                onReadingChange?.(choosing.current)
              }
            }
          }}
        />
        {!!candidates.length && (
          <div className="template-file-conflict">
            <p>
              {tr('admin.contentImageField.chooseOneImageFor', {
                label: label,
              })}
            </p>
            {candidates.map((file, index) => (
              <div key={`${file.name}-${index}`}>
                <span>{file.name}</span>
                <ButtonInline onPress={() => choose(file)}>
                  {tr('admin.contentImageField.useImage')}{' '}
                </ButtonInline>
              </div>
            ))}
            <ButtonInline
              onPress={() => {
                setCandidates([])
                choosing.current = false
                onReadingChange?.(false)
              }}
            >
              {tr('admin.contentImageField.cancelSelection')}{' '}
            </ButtonInline>
          </div>
        )}
      </div>
    </div>
  )
}
