import { copyText } from '../../../../utils/copyText'
import { useEffect, useRef, useState } from 'react'
import { translate as tr, useT } from '../../../../i18n/runtime'
import { ButtonInline } from '../../../../components/ButtonInline'
import { showErrorToast, toastQueue } from '../../../../components/Toast/queue'
import './copy-url.css'

export function copy(text: string, what: string) {
  void copyText(text)
    .then(() =>
      toastQueue.add(
        {
          message: tr('admin.apiAccessSection.whatCopied', { what: what }),
          variant: 'success',
        },
        { timeout: 3000 }
      )
    )
    .catch(showErrorToast)
}

export function CopyUrl({ value, label }: { value: string; label: string }) {
  const tr = useT()
  const [copied, setCopied] = useState(false)
  const resetTimer = useRef<ReturnType<typeof setTimeout> | undefined>(
    undefined
  )
  const copyAttempt = useRef(0)
  useEffect(() => {
    setCopied(false)
    return () => {
      copyAttempt.current += 1
      clearTimeout(resetTimer.current)
    }
  }, [value])
  async function handleCopy() {
    const attempt = ++copyAttempt.current
    try {
      await copyText(value)
      if (attempt !== copyAttempt.current) return
      clearTimeout(resetTimer.current)
      setCopied(true)
      resetTimer.current = setTimeout(() => setCopied(false), 1500)
    } catch (error) {
      if (attempt === copyAttempt.current) showErrorToast(error)
    }
  }
  return (
    <div className="api-access-url">
      <span>{value}</span>
      <ButtonInline
        className="copy-url-button"
        data-copied={copied || undefined}
        aria-label={
          copied
            ? tr('admin.settings.copied')
            : tr('admin.settings.copyUrl', { label })
        }
        onPress={() => void handleCopy()}
      >
        <span className="copy-url-size" aria-hidden="true">
          {tr('admin.settings.copy')}
        </span>
        <span
          className="copy-url-feedback"
          aria-live="polite"
          aria-atomic="true"
        >
          {tr(copied ? 'admin.settings.copied' : 'admin.settings.copy')}
        </span>
      </ButtonInline>
    </div>
  )
}
