import { OverlayScrollArea } from '../OverlayScrollArea'
import { LoadingDots } from '../LoadingDots'
import { translate as tr, useT } from '../../i18n/runtime'

import { Check } from 'lucide-react'
import { Icon } from '../Icon'
import { useEffect, useId, useRef, useState, type RefObject } from 'react'
import { Button, Popover } from 'react-aria-components'
import { publicApi } from '../../api/showcase'
import {
  SHOWCASE_REQUEST_TIMEOUT_MS,
  showcaseLoadFailure,
  type ShowcaseLoadFailure,
} from '../../api/networkError'
import { apiFetch } from '../../pages/admin/api/request'
import { ShowcaseLoadError } from '../../pages/showcase/shared/ShowcaseLoadError'
import './styles.css'

export const normalizeTag = (value: string) =>
  `#${value.trim().replace(/^#+/, '')}`
const tagKey = (value: string) => normalizeTag(value).toLocaleLowerCase()
type Tag = { name: string; template_count: number }

export function TagSuggestions({
  value,
  inputRef,
  onSelect,
  selected = [],
  admin = false,
  anchorToInput = false,
  fixedAnchor,
}: {
  value: string
  inputRef: RefObject<HTMLInputElement | null>
  onSelect: (tag: string) => void
  selected?: string[]
  admin?: boolean
  anchorToInput?: boolean
  fixedAnchor?: RefObject<HTMLElement | null>
}) {
  const tr = useT()

  const id = useId()
  const anchor = useRef<HTMLElement>(null)
  const popover = useRef<HTMLDivElement>(null)
  const [focused, setFocused] = useState(false)
  const [dismissed, setDismissed] = useState(false)
  const [result, setResult] = useState<{
    key: string
    items: Tag[]
    error?: ShowcaseLoadFailure
  }>()
  const [active, setActive] = useState(-1)
  const [retry, setRetry] = useState(0)
  const retryValue = useRef<string | null>(null)
  const open = focused && value.trimStart().startsWith('#') && !dismissed
  const loading = result?.key !== value
  const items = loading ? [] : result.items
  useEffect(() => {
    setDismissed(false)
    setActive(-1)
  }, [value])
  useEffect(() => {
    if (!open) return
    const controller = new AbortController()
    const timer = setTimeout(() => {
      const skipShowcaseDebug = retryValue.current === value
      retryValue.current = null
      const query = new URLSearchParams({
        q: value.trim().replace(/^#+/, ''),
        limit: '8',
      })
      const request = admin
        ? apiFetch(`/api/admin/tags?${query}`, {
            signal: controller.signal,
          }).then((r) => r.json())
        : publicApi
            .get<{
              items: Tag[]
            }>(`tags?${query}`, {
              signal: controller.signal,
              timeout: SHOWCASE_REQUEST_TIMEOUT_MS,
              silentNetworkError: true,
              skipShowcaseDebug,
            })
            .then((r) => r.data)
      void request
        .then((data) => {
          if (!controller.signal.aborted)
            setResult({ key: value, items: data.items })
        })
        .catch((error: unknown) => {
          if (!controller.signal.aborted)
            setResult({
              key: value,
              items: [],
              error: showcaseLoadFailure(error),
            })
        })
    }, 300)
    return () => {
      clearTimeout(timer)
      controller.abort()
    }
  }, [value, open, admin, retry])
  useEffect(() => {
    const input = inputRef.current
    if (!input) return
    anchor.current = anchorToInput ? input : input.parentElement
    const focus = () => {
      setFocused(true)
      setDismissed(false)
    }
    const blur = (event: FocusEvent) => {
      if (
        event.relatedTarget instanceof Node &&
        popover.current?.contains(event.relatedTarget)
      )
        return
      setFocused(false)
    }
    input.addEventListener('focus', focus)
    input.addEventListener('blur', blur)
    return () => {
      input.removeEventListener('focus', focus)
      input.removeEventListener('blur', blur)
    }
  }, [inputRef, anchorToInput, admin])
  useEffect(() => {
    const input = inputRef.current
    if (!input || !open) return
    input.setAttribute('role', 'combobox')
    input.setAttribute('aria-expanded', 'true')
    input.setAttribute('aria-controls', id)
    input.setAttribute('aria-autocomplete', 'list')
    if (active >= 0)
      input.setAttribute('aria-activedescendant', `${id}-${active}`)
    const keydown = (event: KeyboardEvent) => {
      if (event.isComposing || event.keyCode === 229) return
      if (event.key === 'Escape') {
        event.preventDefault()
        event.stopImmediatePropagation()
        setDismissed(true)
      }
      if (
        (event.key === 'ArrowDown' || event.key === 'ArrowUp') &&
        items.length
      ) {
        event.preventDefault()
        event.stopImmediatePropagation()
        setActive((previous) =>
          previous < 0
            ? event.key === 'ArrowDown'
              ? 0
              : items.length - 1
            : (previous + (event.key === 'ArrowDown' ? 1 : -1) + items.length) %
              items.length
        )
      }
      if (event.key === 'Enter' && active >= 0 && items[active]) {
        event.preventDefault()
        event.stopImmediatePropagation()
        if (!selected.some((tag) => tagKey(tag) === tagKey(items[active].name)))
          onSelect(items[active].name)
        setDismissed(true)
      }
    }
    input.addEventListener('keydown', keydown, true)
    return () => {
      input.removeEventListener('keydown', keydown, true)
      for (const attr of [
        'role',
        'aria-expanded',
        'aria-controls',
        'aria-autocomplete',
        'aria-activedescendant',
      ])
        input.removeAttribute(attr)
    }
  }, [open, active, items, selected, onSelect, inputRef, id])
  useEffect(() => {
    if (active >= 0)
      document
        .getElementById(`${id}-${active}`)
        ?.scrollIntoView({ block: 'nearest' })
  }, [active, id])
  return (
    <Popover
      ref={popover}
      isOpen={open}
      onOpenChange={(next) => {
        if (!next) setDismissed(true)
      }}
      triggerRef={fixedAnchor ?? anchor}
      shouldFlip={!fixedAnchor}
      isNonModal
      placement="bottom start"
      offset={8}
      className="tag-suggestions"
      data-app-theme={admin ? 'admin' : 'showcase'}
      shouldCloseOnInteractOutside={(element) =>
        !inputRef.current?.parentElement?.contains(element)
      }
    >
      <div className="tag-suggestions-heading">
        {value.trim() === '#'
          ? tr('showcase.tags.popularTags')
          : tr('common.fields.tags')}
      </div>
      <OverlayScrollArea
        className="tag-suggestions-scroll"
        label={tr('common.fields.tags')}
        tabIndex={-1}
      >
        <div
          id={id}
          role="listbox"
          aria-label={tr('common.fields.tags')}
          aria-busy={loading}
          className="tag-suggestions-list"
        >
          {loading ? (
            <div
              role="status"
              aria-label={tr('showcase.tags.loadingTags')}
              className="tag-suggestions-loading"
            >
              <LoadingDots />
            </div>
          ) : result?.error ? (
            admin && (
              <div role="alert" className="tag-suggestions-empty">
                {tr('showcase.tags.unableToLoadTags')}
              </div>
            )
          ) : !items.length ? (
            <div className="tag-suggestions-empty">
              {tr('common.empty.notResults')}
            </div>
          ) : (
            items.map((tag, index) => {
              const added = selected.some(
                (value) => tagKey(value) === tagKey(tag.name)
              )
              return (
                <div
                  id={`${id}-${index}`}
                  key={tag.name}
                  role="option"
                  onPointerDown={(event) => event.preventDefault()}
                  aria-selected={added}
                >
                  <Button
                    aria-disabled={added}
                    className="tag-suggestions-option"
                    data-active={active === index || undefined}
                    data-selected={added || undefined}
                    onHoverStart={() => setActive(index)}
                    onMouseDown={(event) => event.preventDefault()}
                    onPress={() => {
                      if (!added) onSelect(tag.name)
                      setDismissed(true)
                      inputRef.current?.focus()
                    }}
                  >
                    <span>{tag.name}</span>
                    <small
                      aria-label={
                        added && admin ? tr('common.feedback.added') : undefined
                      }
                    >
                      {added ? (
                        admin ? (
                          <Icon icon={Check} size={16} color="currentColor" />
                        ) : (
                          '✓ added'
                        )
                      ) : (
                        `${tag.template_count} ${tag.template_count === 1 ? 'template' : 'templates'}`
                      )}
                    </small>
                  </Button>
                </div>
              )
            })
          )}
        </div>
      </OverlayScrollArea>
      {!admin && !loading && result?.error && (
        <div
          onBlur={(event) => {
            if (event.relatedTarget !== inputRef.current) setFocused(false)
          }}
        >
          <ShowcaseLoadError
            failure={result.error}
            onRetry={() => {
              retryValue.current = value
              inputRef.current?.focus()
              setResult(undefined)
              setRetry((attempt) => attempt + 1)
            }}
          />
        </div>
      )}
    </Popover>
  )
}
