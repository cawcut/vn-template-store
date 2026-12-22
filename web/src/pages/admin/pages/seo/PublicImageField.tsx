import { translate as tr, useT } from '../../../../i18n/runtime'

import { useEffect, useRef, useState } from 'react'
import {
  ContentImageField,
  imageDraft,
  type ImageDraft,
} from '../content/ContentImageField'
import { useUploadLimits } from '../templates/useUploadLimits'
import { uploadFile } from '../../api/uploads'
import { LogoPicker } from './LogoPicker'
export function PublicImageField({
  label,
  value,
  onChange,
  busy,
  onPendingChange,
  compact = false,
}: {
  compact?: boolean
  label: string
  value: string
  onChange: (value: string) => void
  busy: boolean
  onPendingChange: (value: boolean) => void
}) {
  const tr = useT()

  const [draft, setDraft] = useState<ImageDraft>(imageDraft(null, value))
  const [pending, setPending] = useState(false)
  const [progress, setProgress] = useState<number>()
  const [error, setError] = useState('')
  const [reading, setReading] = useState(false)
  useEffect(
    () => onPendingChange(pending || reading || !!error),
    [pending, reading, error, onPendingChange]
  )
  const controller = useRef<AbortController | null>(null)
  const generation = useRef(0)
  const limits = useUploadLimits()
  useEffect(() => {
    setDraft(imageDraft(null, value))
  }, [value])
  useEffect(
    () => () => {
      controller.current?.abort()
      generation.current++
      onPendingChange(false)
    },
    []
  )
  async function change(next: ImageDraft) {
    controller.current?.abort()
    const ticket = ++generation.current
    setDraft(next)
    setError('')
    if (!next.file) {
      setPending(false)
      onChange(next.url)
      return
    }
    const request = new AbortController()
    controller.current = request
    setPending(true)
    try {
      let url = ''
      await uploadFile(
        'cover',
        next.file,
        setProgress,
        request.signal,
        true,
        (result) => {
          url = result.file_url ?? ''
        }
      )
      if (generation.current !== ticket) return
      if (!url)
        throw new Error(
          tr('admin.settings.theServerDidNotReturnAPublicImageAddressRetryThe')
        )
      onChange(url)
      setDraft(imageDraft(null, url))
    } catch (cause) {
      if (!request.signal.aborted && generation.current === ticket)
        setError(
          cause instanceof Error
            ? cause.message
            : tr('admin.settings.couldNotUploadImage')
        )
    } finally {
      if (generation.current === ticket) setPending(false)
    }
  }
  return (
    <>
      {compact ? (
        <LogoPicker
          uploading={pending}
          value={draft}
          onChange={(next) => void change(next)}
          busy={busy || pending}
          maxBytes={limits.maxBytes}
          progress={progress}
        />
      ) : (
        <ContentImageField
          label={label}
          description={tr(
            'admin.settings.optionalChooseAnImageToUploadReplaceOrRemoveLeaveBlank'
          )}
          value={draft}
          onChange={(next) => void change(next)}
          busy={busy || pending}
          progress={progress}
          maxBytes={limits.maxBytes}
          onReadingChange={setReading}
          preview="wide"
        />
      )}
    </>
  )
}
