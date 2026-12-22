import {
  useEffect,
  useId,
  useRef,
  useState,
  type HTMLAttributes,
  type Ref,
} from 'react'
import { Focusable } from 'react-aria-components'
import './styles.css'

type Metrics = {
  height: number
  thumb: number
  top: number
  maximum: number
  value: number
}
const inset = 2
const minimumThumb = 28

/** Keep native wheel/touch scrolling; render only its draggable indicator above content. */
export function OverlayScrollArea({
  children,
  className = '',
  label,
  ref,
  ...props
}: HTMLAttributes<HTMLDivElement> & {
  label: string
  ref?: Ref<HTMLDivElement>
}) {
  const viewport = useRef<HTMLDivElement | null>(null)
  const drag = useRef<AbortController | null>(null)
  const generatedId = useId()
  const id = props.id ?? generatedId
  const [metrics, setMetrics] = useState<Metrics>({
    height: 0,
    thumb: 0,
    top: 0,
    maximum: 0,
    value: 0,
  })
  useEffect(() => {
    const node = viewport.current!
    let frame = 0
    const update = () => {
      frame = 0
      const height = Math.max(0, node.clientHeight - inset * 2)
      const maximum = Math.max(0, node.scrollHeight - node.clientHeight)
      const thumb = Math.min(
        height,
        Math.max(
          minimumThumb,
          (height * node.clientHeight) / Math.max(1, node.scrollHeight)
        )
      )
      const value = Math.max(0, Math.min(maximum, node.scrollTop))
      const next = {
        height,
        thumb,
        maximum,
        value,
        top: maximum ? (value / maximum) * (height - thumb) : 0,
      }
      setMetrics((previous) =>
        Object.keys(next).every(
          (key) => previous[key as keyof Metrics] === next[key as keyof Metrics]
        )
          ? previous
          : next
      )
    }
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(update)
    }
    const resize = new ResizeObserver(schedule)
    const observe = () => {
      resize.disconnect()
      resize.observe(node)
      for (const child of node.children) resize.observe(child)
      schedule()
    }
    const mutation = new MutationObserver(observe)
    mutation.observe(node, { childList: true })
    node.addEventListener('scroll', schedule, { passive: true })
    observe()
    return () => {
      resize.disconnect()
      mutation.disconnect()
      node.removeEventListener('scroll', schedule)
      cancelAnimationFrame(frame)
      drag.current?.abort()
    }
  }, [])
  return (
    <div className={`overlay-scroll-frame ${className}-frame`}>
      <div
        {...props}
        id={id}
        tabIndex={props.tabIndex ?? 0}
        role={props.role ?? 'region'}
        aria-label={props['aria-label'] ?? label}
        className={`overlay-scroll-native ${className}`}
        ref={(node) => {
          viewport.current = node
          if (typeof ref === 'function') ref(node)
          else if (ref) ref.current = node
        }}
      >
        {children}
      </div>
      {metrics.maximum > 0 && (
        <div className="overlay-scroll-track">
          <Focusable>
            <div
              tabIndex={0}
              className="overlay-scroll-thumb"
              role="scrollbar"
              aria-label={label}
              aria-controls={id}
              aria-orientation="vertical"
              aria-valuemin={0}
              aria-valuemax={Math.round(metrics.maximum)}
              aria-valuenow={Math.round(metrics.value)}
              style={{
                height: metrics.thumb,
                transform: `translateY(${metrics.top}px)`,
              }}
              onPointerDown={(event) => {
                if (event.button !== 0) return
                event.preventDefault()
                event.currentTarget.focus({ preventScroll: true })
                event.currentTarget.setPointerCapture(event.pointerId)
                const node = viewport.current!
                const start = event.clientY
                const scroll = node.scrollTop
                const scale =
                  metrics.maximum / Math.max(1, metrics.height - metrics.thumb)
                drag.current?.abort()
                const controller = new AbortController()
                drag.current = controller
                window.addEventListener(
                  'pointermove',
                  (move) => {
                    node.scrollTop = scroll + (move.clientY - start) * scale
                  },
                  { signal: controller.signal }
                )
                window.addEventListener('pointerup', () => controller.abort(), {
                  once: true,
                  signal: controller.signal,
                })
                window.addEventListener(
                  'pointercancel',
                  () => controller.abort(),
                  { once: true, signal: controller.signal }
                )
              }}
              onWheel={(event) => {
                const node = viewport.current!
                const unit =
                  event.deltaMode === 1
                    ? 16
                    : event.deltaMode === 2
                      ? node.clientHeight
                      : 1
                node.scrollTop += event.deltaY * unit
              }}
              onKeyDown={(event) => {
                const node = viewport.current!
                const keys: Record<string, number> = {
                  ArrowDown: 40,
                  ArrowUp: -40,
                  PageDown: node.clientHeight * 0.9,
                  PageUp: -node.clientHeight * 0.9,
                  Home: -node.scrollHeight,
                  End: node.scrollHeight,
                }
                if (event.key in keys) {
                  event.preventDefault()
                  event.stopPropagation()
                  node.scrollTop += keys[event.key]
                }
              }}
            />
          </Focusable>
        </div>
      )}
    </div>
  )
}
