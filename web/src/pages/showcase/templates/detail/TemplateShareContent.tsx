import { useEffect, useId, useRef, useState } from 'react'
import { Button, Dialog, Heading, Link } from 'react-aria-components'
import { Check, Copy, X, Image as ImageIcon, ChevronRight } from 'lucide-react'
import { Icon } from '../../../../components/Icon'
import { Image } from '../../../../components/Image'
import { useT } from '../../../../i18n/runtime'
import type { TemplateDetail } from '../../../../api/showcase'
import { useShowcase } from '../../layout/ShowcaseContext'
import { copyText } from '../../../../utils/copyText'
import { mediaFor } from '../../../../utils/templateMedia'
import {
  platformShareUrl,
  shareNetworks,
} from '../../../../utils/templateShare'

export function TemplateShareContent({
  detail,
  url,
  onCreatePoster,
}: {
  detail: TemplateDetail
  url: string
  onCreatePoster: () => void
}) {
  const tr = useT()
  const store = useShowcase()?.store
  const inputId = useId()
  const [state, setState] = useState<'idle' | 'copied' | 'error' | 'email'>(
    'idle'
  )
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
      await copyText(url)
      if (attempt.current !== current) return
      setState('copied')
      timer.current = setTimeout(() => setState('idle'), 2000)
    } catch {
      if (attempt.current === current) setState('error')
    }
  }
  return (
    <Dialog className="template-share-dialog">
      {({ close }) => (
        <>
          <div className="template-share-handle" aria-hidden="true" />
          <div className="template-share-heading">
            <Heading slot="title">
              {tr('showcase.preview.shareTemplate')}
            </Heading>
            <Button
              className="template-share-close"
              aria-label={tr('showcase.preview.closeSharing')}
              onPress={close}
            >
              <Icon icon={X} size="var(--space-20)" color="currentColor" />
            </Button>
          </div>
          <div className="template-share-summary">
            <Image
              src={mediaFor(detail).cover}
              alt=""
              width={48}
              height={64}
              objectFit="cover"
            />
            <div>
              <strong>{detail.title}</strong>
              <p>
                {store ?? tr('showcase.templateDetailPage.vNTemplateStore')}
              </p>
            </div>
          </div>
          <div className="template-share-networks">
            {shareNetworks.map((network) => (
              <Link
                key={network.service}
                href={platformShareUrl(network.service, url, detail.title)}
                target={network.service === 'email' ? undefined : '_blank'}
                rel={
                  network.service === 'email'
                    ? undefined
                    : 'noopener noreferrer'
                }
                onPress={
                  network.service === 'email'
                    ? () => {
                        attempt.current++
                        clearTimeout(timer.current)
                        setState('email')
                      }
                    : undefined
                }
                className="template-share-network"
                aria-label={tr('showcase.preview.shareOn', {
                  platform: network.name,
                })}
              >
                <span
                  className="template-share-network-icon"
                  data-service={network.service}
                  aria-hidden="true"
                >
                  <span>{network.fallback}</span>
                  <img
                    src={`https://static.addtoany.com/buttons/32/${network.service}.png`}
                    alt=""
                    onError={(event) => {
                      event.currentTarget.style.display = 'none'
                    }}
                  />
                </span>
                <span>
                  {network.service === 'email'
                    ? tr('showcase.preview.email')
                    : network.name}
                </span>
              </Link>
            ))}
          </div>
          <label className="template-share-label" htmlFor={inputId}>
            {tr('showcase.preview.templateLink')}
          </label>
          <div className="template-share-copy-row">
            <input
              id={inputId}
              value={url}
              readOnly
              onFocus={(event) => event.currentTarget.select()}
            />
            <Button
              className="template-share-copy"
              onPress={() => void copy()}
              data-copied={state === 'copied' || undefined}
            >
              <Icon
                icon={state === 'copied' ? Check : Copy}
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
                  : 'showcase.preview.copyLink'
              )}
            </Button>
          </div>
          <Button
            className="template-share-poster-entry"
            onPress={onCreatePoster}
          >
            <span className="template-share-poster-icon">
              <Icon
                icon={ImageIcon}
                size="var(--space-20)"
                color="currentColor"
              />
            </span>
            <span>
              <strong>{tr('showcase.poster.create')}</strong>
              <small>{tr('showcase.poster.entryDescription')}</small>
            </span>
            <Icon
              icon={ChevronRight}
              size="var(--space-16)"
              color="currentColor"
            />
          </Button>
          <p
            className={
              state === 'error' || state === 'email'
                ? 'showcase-share-error'
                : 'showcase-sr-only'
            }
            role="status"
          >
            {state === 'copied'
              ? tr('showcase.preview.linkCopied')
              : state === 'email'
                ? tr('showcase.preview.emailHint')
                : state === 'error'
                  ? tr('showcase.preview.copyLinkFailed')
                  : ''}
          </p>
        </>
      )}
    </Dialog>
  )
}
