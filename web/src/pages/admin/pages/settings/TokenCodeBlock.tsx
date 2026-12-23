import { OverlayScrollArea } from '../../../../components/OverlayScrollArea'
import { copyText } from '../../../../utils/copyText'
import { useEffect, useRef, useState } from 'react'
import { Button } from 'react-aria-components'
import { useT } from '../../../../i18n/runtime'
import { showErrorToast } from '../../../../components/Toast/queue'

export function TokenCodeBlock({
  value,
  label,
}: {
  value: string
  label: string
}) {
  const tr = useT()
  const [copied, setCopied] = useState(false)
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const attempt = useRef(0)
  useEffect(
    () => () => {
      clearTimeout(timer.current)
      attempt.current++
    },
    [value]
  )
  async function copyCode() {
    const current = ++attempt.current
    try {
      await copyText(value)
      if (current !== attempt.current) return
      clearTimeout(timer.current)
      setCopied(true)
      timer.current = setTimeout(() => setCopied(false), 1500)
    } catch (error) {
      if (current === attempt.current) showErrorToast(error)
    }
  }
  return (
    <div className="token-code-block">
      <Button
        className="token-code-copy"
        aria-label={label}
        onPress={() => void copyCode()}
      >
        <svg
          aria-hidden="true"
          width="16"
          height="16"
          viewBox="0 0 15 15"
          fill="none"
          className="token-code-icon"
          data-visible={!copied}
        >
          <path d="M6.875 5.625H12.5C13.1904 5.625 13.75 6.18464 13.75 6.875V12.5C13.75 13.1904 13.1904 13.75 12.5 13.75H6.875C6.18464 13.75 5.625 13.1904 5.625 12.5V6.875C5.625 6.18464 6.18464 5.625 6.875 5.625Z" />
          <path d="M3.125 9.375H2.5C1.81 9.375 1.25 8.815 1.25 8.125V2.5C1.25 1.81 1.81 1.25 2.5 1.25H8.125C8.815 1.25 9.375 1.81 9.375 2.5V3.125" />
        </svg>
        <svg
          aria-hidden="true"
          width="16"
          height="16"
          viewBox="0 0 16 16"
          fill="none"
          className="token-code-icon"
          data-visible={copied}
        >
          <path d="m3.5 8.5 3 3 6-7" />
        </svg>
        <span className="sr-only" aria-live="polite">
          {copied ? tr('admin.settings.copied') : ''}
        </span>
      </Button>
      <OverlayScrollArea
        orientation="horizontal"
        className="token-code-scroll"
        label={label}
      >
        <pre>
          <code>{value}</code>
        </pre>
      </OverlayScrollArea>
    </div>
  )
}
