import { imageUploadLimit, validateImageSize } from '../../api/imageUploadLimit'
import { Image } from '../../../../components/Image'
import { LoadingDots } from '../../../../components/LoadingDots'
import { translate as tr, useT } from '../../../../i18n/runtime'
import { useEffect, useState, useRef } from 'react'
import { Button as AriaButton, TooltipTrigger } from 'react-aria-components'
import vnLogo from '../../../../assets/image/vn-logo.png'
import { Tooltip } from '../../../../components/Tooltip'
import { ButtonInline } from '../../../../components/ButtonInline'
import { SettingsRow } from '../../components/SettingsForm'

import type { ImageDraft } from '../content/ContentImageField'

/** Mirrors product settings UploadLogo while retaining the shared upload lifecycle. */
export function LogoPicker({
  value,
  onChange,
  busy,
  maxBytes,
  progress,
  uploading,
}: {
  value: ImageDraft
  onChange: (value: ImageDraft) => void
  busy: boolean
  maxBytes: number | null
  progress?: number
  uploading: boolean
}) {
  const tr = useT()
  maxBytes = imageUploadLimit(maxBytes)

  const inputRef = useRef<HTMLInputElement>(null)
  const [preview, setPreview] = useState(value.url)
  const [error, setError] = useState('')
  const [tooltipOpen, setTooltipOpen] = useState(false)
  useEffect(() => {
    if (!value.file) {
      setPreview(value.url)
      return
    }
    const url = URL.createObjectURL(value.file)
    setPreview(url)
    return () => URL.revokeObjectURL(url)
  }, [value.file, value.url])
  const hasImage = Boolean(value.file || value.url)
  const actionLabel = tr('admin.settings.changeIcon')
  const disabled = busy || !maxBytes
  function select(files: FileList | null) {
    const file = files?.[0]
    if (!file || disabled) return
    if (!validateImageSize(file)) {
      setError(tr('admin.imageUploadLimit.tooLarge'))
      return
    }
    if (
      !['image/jpeg', 'image/png'].includes(file.type) ||
      !file.size ||
      file.size > maxBytes!
    ) {
      setError(tr('admin.settings.chooseANonEmptyJPGOrPNGWithinTheUploadLimit'))
      return
    }
    setError('')
    onChange({ id: null, url: '', file })
  }
  return (
    <SettingsRow
      label={tr('common.fields.logo')}
      description={tr('admin.imageUploadLimit.help')}
    >
      <div className="settings-logo-picker">
        <input
          ref={inputRef}
          type="file"
          accept="image/jpeg,image/png"
          aria-label={actionLabel}
          hidden
          disabled={disabled}
          onChange={(event) => {
            select(event.currentTarget.files)
            event.currentTarget.value = ''
          }}
        />
        <AriaButton
          className="settings-logo-preview settings-identity-image"
          aria-label={actionLabel}
          isDisabled={disabled}
          onPress={() => inputRef.current?.click()}
        >
          {preview ? (
            <Image src={preview} alt="" />
          ) : (
            <Image className="settings-logo-fallback" src={vnLogo} alt="" />
          )}
        </AriaButton>
        <TooltipTrigger
          delay={300}
          closeDelay={0}
          isOpen={tooltipOpen}
          onOpenChange={setTooltipOpen}
        >
          <ButtonInline
            onHoverStart={() => setTooltipOpen(true)}
            onHoverEnd={() => setTooltipOpen(false)}
            onFocus={() => setTooltipOpen(true)}
            onBlur={() => setTooltipOpen(false)}
            tone="emphasis"
            isDisabled={disabled}
            onPress={() => inputRef.current?.click()}
          >
            {actionLabel}
          </ButtonInline>
          <Tooltip placement="top" showArrow>
            {tr('admin.settings.jPGOrPNGUpTo10MB512X512Px')}
          </Tooltip>
        </TooltipTrigger>
        <ButtonInline
          tone="emphasis"
          isDisabled={disabled || !hasImage}
          onPress={() => {
            setError('')
            onChange({ id: null, url: '', file: null })
          }}
        >
          {tr('admin.settings.resetLogo')}
        </ButtonInline>
        {uploading && (
          <span className="settings-logo-progress" role="status">
            <LoadingDots />{' '}
            {progress !== undefined && `${Math.round(progress)}%`}
          </span>
        )}
      </div>
      {error && <span role="alert">{error}</span>}
    </SettingsRow>
  )
}
