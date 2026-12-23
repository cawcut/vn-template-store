import { copyText } from '../../../../utils/copyText'
import { useEffect, useRef, useState } from 'react'
import { Share2, Check } from 'lucide-react'
import { Button } from 'react-aria-components'
import { Icon } from '../../../../components/Icon'
import { useT } from '../../../../i18n/runtime'
import {
  explicitLocaleFromPath,
  marketPrefix,
  stripMarketPrefix,
} from '../../../../i18n/locales'
import { templateShortPath } from '../../../../../../src/showcase-routes'
import type { TemplateDetail } from '../../../../api/showcase'
import './TemplateShareButton.css'

export function TemplateShareButton({
  detail,
  admin = false,
}: {
  detail: TemplateDetail
  admin?: boolean
}) {
  const tr = useT()
  const [state, setState] = useState<'idle' | 'copied' | 'error'>('idle')
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const attempt = useRef(0)
  useEffect(
    () => () => {
      attempt.current++
      clearTimeout(timer.current)
    },
    []
  )
  async function copy() {
    const current = ++attempt.current
    clearTimeout(timer.current)
    try {
      const pathname = window.location.pathname
      const locale = explicitLocaleFromPath(stripMarketPrefix(pathname))
      const path =
        marketPrefix(pathname) +
        (locale ? `/${locale}` : '') +
        templateShortPath(detail.id)
      const url =
        admin && detail.showcase_url
          ? new URL(
              detail.showcase_url.replace(/\/$/, '') +
                templateShortPath(detail.id)
            ).href
          : new URL(path, window.location.origin).href
      await copyText(url)
      if (current !== attempt.current) return
      setState('copied')
      timer.current = setTimeout(() => setState('idle'), 2000)
    } catch {
      if (current === attempt.current) setState('error')
    }
  }
  return (
    <>
      <Button
        className="showcase-share"
        onPress={() => void copy()}
        data-copied={state === 'copied' || undefined}
      >
        <Icon
          icon={state === 'copied' ? Check : Share2}
          size="var(--space-16)"
          color={
            state === 'copied'
              ? 'var(--desktop-color-green-06)'
              : 'currentColor'
          }
        />
        {tr(
          state === 'copied'
            ? 'showcase.preview.copied'
            : 'showcase.preview.share'
        )}
      </Button>
      <span
        className={
          state === 'error' ? 'showcase-share-error' : 'showcase-sr-only'
        }
        role="status"
      >
        {state === 'copied'
          ? tr('showcase.preview.linkCopied')
          : state === 'error'
            ? tr('showcase.preview.copyLinkFailed')
            : ''}
      </span>
    </>
  )
}
