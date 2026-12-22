import { ShowcaseSectionHeader } from '../../../components/ShowcaseSectionHeader'
import { useT } from '../../../i18n/runtime'

import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Button } from 'react-aria-components'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { collectionCoverUrl, type Collection } from '../../../api/showcase'
import { Icon } from '../../../components/Icon'
import { CollectionCard } from './CollectionCards'
import { collectionsPath } from '../../../../../src/showcase-routes'

export function CollectionCarousel({ items }: { items: Collection[] }) {
  const tr = useT()

  const region = useRef<HTMLElement>(null)
  const gesture = useRef<{ x: number; y: number; id: number } | null>(null)
  const suppressClickUntil = useRef(0)
  const [compact, setCompact] = useState(false)
  const [position, setPosition] = useState(0)
  const [outgoing, setOutgoing] = useState<{
    items: Collection[]
    direction: number
  } | null>(null)
  const animating = useRef(false)
  const visibleCount = compact ? 1 : 3
  const lastPosition = Math.max(0, items.length - visibleCount)
  const start = Math.min(position, lastPosition)
  const visibleItems = items.slice(start, start + visibleCount)
  const canPrevious = start > 0
  const canNext = start < lastPosition

  useEffect(() => {
    const query = matchMedia('(max-width: 700px)')
    const update = () => setCompact(query.matches)
    update()
    query.addEventListener('change', update)
    return () => query.removeEventListener('change', update)
  }, [])

  useEffect(() => {
    const nearby = items.slice(
      Math.max(0, start - visibleCount),
      start + visibleCount * 2
    )
    nearby.forEach((item) => {
      const src = collectionCoverUrl(item)
      if (src) {
        const image = new Image()
        image.src = src
        void image.decode().catch(() => {})
      }
    })
  }, [items, start, visibleCount])

  useLayoutEffect(() => {
    if (!outgoing || !region.current) return
    const current = region.current.querySelector<HTMLElement>('[data-current]')
    const previous =
      region.current.querySelector<HTMLElement>('[data-outgoing]')
    if (!current || !previous) return
    const styles = getComputedStyle(region.current)
    const durationValue = styles
      .getPropertyValue('--duration-collection-carousel')
      .trim()
    const duration =
      parseFloat(durationValue) * (durationValue.endsWith('ms') ? 1 : 1000)
    const easing = styles
      .getPropertyValue('--easing-collection-carousel')
      .trim()
    const card = current.querySelector<HTMLElement>(
      '.collection-carousel-slide'
    )
    if (!card) return
    const distance =
      card.getBoundingClientRect().width +
      parseFloat(getComputedStyle(current).columnGap)
    const offset = outgoing.direction * distance
    const options = { duration, easing, fill: 'both' as const }
    const animations = [
      current.animate(
        [
          { transform: `translate3d(${offset}px, 0, 0)` },
          { transform: 'translate3d(0, 0, 0)' },
        ],
        options
      ),
      previous.animate(
        [
          { transform: 'translate3d(0, 0, 0)' },
          { transform: `translate3d(${-offset}px, 0, 0)` },
        ],
        options
      ),
    ]
    let cancelled = false
    const finish = () => {
      if (cancelled) return
      animating.current = false
      setOutgoing(null)
    }
    const query = matchMedia('(prefers-reduced-motion: reduce)')
    const stopMotion = () =>
      animations.forEach((animation) => animation.finish())
    query.addEventListener('change', stopMotion)
    let viewportWidth = window.innerWidth
    const onResize = () => {
      if (window.innerWidth === viewportWidth) return
      viewportWidth = window.innerWidth
      stopMotion()
    }
    window.addEventListener('resize', onResize)
    void Promise.all(animations.map((animation) => animation.finished))
      .then(finish)
      .catch(() => {})
    return () => {
      cancelled = true
      animations.forEach((animation) => animation.cancel())
      query.removeEventListener('change', stopMotion)
      window.removeEventListener('resize', onResize)
    }
  }, [outgoing])

  function move(direction: number) {
    const next = Math.max(0, Math.min(lastPosition, start + direction))
    if (next === start || animating.current) return
    if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
      animating.current = true
      setOutgoing({ items: visibleItems, direction })
    }
    const focused = document.activeElement
    setPosition(next)
    requestAnimationFrame(() => {
      if (focused instanceof HTMLElement && !focused.isConnected) {
        region.current
          ?.querySelector<HTMLElement>('.collection-card')
          ?.focus({ preventScroll: true })
      }
    })
  }

  return (
    <section
      ref={region}
      className="collection-section collection-featured"
      aria-label={tr('showcase.text.collections')}
      aria-roledescription={
        items.length > visibleCount ? 'carousel' : undefined
      }
      onKeyDown={(event) => {
        if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey)
          return
        if (event.key === 'ArrowLeft' && canPrevious) {
          event.preventDefault()
          move(-1)
        } else if (event.key === 'ArrowRight' && canNext) {
          event.preventDefault()
          move(1)
        }
      }}
    >
      <ShowcaseSectionHeader
        title={tr('showcase.text.collections')}
        href={collectionsPath}
      />
      <div
        className="collection-carousel-stage"
        data-animating={outgoing ? true : undefined}
      >
        {outgoing && (
          <div
            className="collection-grid collection-carousel-outgoing"
            data-outgoing
            inert
            aria-hidden="true"
          >
            {outgoing.items.map((item) => (
              <div key={item.id} className="collection-carousel-slide">
                <CollectionCard item={item} />
              </div>
            ))}
          </div>
        )}
        <div
          className="collection-grid"
          data-current
          onTouchStartCapture={(event) => {
            suppressClickUntil.current = 0
            const touch = event.touches.length === 1 ? event.touches[0] : null
            gesture.current = touch
              ? { x: touch.clientX, y: touch.clientY, id: touch.identifier }
              : null
          }}
          onTouchEndCapture={(event) => {
            const initial = gesture.current
            gesture.current = null
            if (!initial) return
            const touch = Array.from(event.changedTouches).find(
              (item) => item.identifier === initial.id
            )
            if (!touch) return
            const dx = initial.x - touch.clientX
            const dy = initial.y - touch.clientY
            if (Math.abs(dx) <= Math.abs(dy) * 1.2) return
            if (Math.abs(dx) > 10) suppressClickUntil.current = Date.now() + 750
            if (
              Math.abs(dx) >=
              Math.max(32, event.currentTarget.clientWidth * 0.1)
            )
              move(dx > 0 ? 1 : -1)
          }}
          onTouchCancel={() => {
            gesture.current = null
          }}
          onClickCapture={(event) => {
            if (Date.now() < suppressClickUntil.current) {
              event.preventDefault()
              event.stopPropagation()
            }
          }}
        >
          {visibleItems.map((item, index) => (
            <div key={item.id} className="collection-carousel-slide">
              <CollectionCard item={item} />
              {((index === 0 && canPrevious) ||
                (index === visibleItems.length - 1 && canNext)) && (
                <div className="collection-carousel-controls">
                  {index === 0 && canPrevious && (
                    <Button
                      className="collection-carousel-arrow is-previous"
                      aria-label={tr('showcase.collections.previous', {
                        count: visibleCount,
                      })}
                      onPress={() => move(-1)}
                    >
                      <Icon icon={ChevronLeft} color="currentColor" />
                    </Button>
                  )}
                  {index === visibleItems.length - 1 && canNext && (
                    <Button
                      className="collection-carousel-arrow is-next"
                      aria-label={tr('showcase.collections.next', {
                        count: visibleCount,
                      })}
                      onPress={() => move(1)}
                    >
                      <Icon icon={ChevronRight} color="currentColor" />
                    </Button>
                  )}
                </div>
              )}
            </div>
          ))}
        </div>
      </div>
      <span className="showcase-sr-only" aria-live="polite" aria-atomic="true">
        {items.length
          ? tr('common.counts.collectionRange', {
              start: start + 1,
              end: start + visibleItems.length,
              total: items.length,
            })
          : ''}
      </span>
    </section>
  )
}
