import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from 'react'

const NO_HIGHLIGHT = { ids: [] as number[], version: 0 }

/** Animate committed rows, including Aria's deferred collection rendering. */
export function useTableRowMotion(
  motion: {
    ids: number[]
    version: number
    changes?: Record<number, number>
  } = NO_HIGHLIGHT
) {
  const rootRef = useRef<HTMLDivElement | null>(null)
  const observerRef = useRef<MutationObserver | null>(null)
  const newest = useRef<number[]>([])
  const processed = useRef(new Map<number, number>())
  const timers = useRef(new Map<number, ReturnType<typeof setTimeout>>())
  const [highlighted, setHighlighted] = useState<number[]>([])
  const container = useCallback((root: HTMLDivElement | null) => {
    observerRef.current?.disconnect()
    rootRef.current = root
    if (!root) return
    let previous = new Map<number, number>()
    const measure = () => {
      const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches
      const positions = new Map<number, number>()
      const rows = [...root.querySelectorAll<HTMLElement>('[data-row-id]')]
      const sameRows =
        rows.length === previous.size &&
        rows.every((row) => previous.has(Number(row.dataset.rowId)))
      for (const row of rows) {
        const id = Number(row.dataset.rowId)
        const top = row.offsetTop
        positions.set(id, top)
        const before = previous.get(id)
        if (!reduced && sameRows && before !== undefined && before !== top) {
          row.animate(
            [
              { transform: `translateY(${before - top}px)` },
              { transform: 'translateY(0)' },
            ],
            {
              duration: Number.parseFloat(
                getComputedStyle(root).getPropertyValue(
                  '--duration-collection-reorder'
                )
              ),
              easing: 'ease-in-out',
            }
          )
        }
      }
      previous = positions
      const target = [...newest.current]
        .reverse()
        .map((id) =>
          root.querySelector<HTMLElement>(
            `[data-row-id="${id}"][data-switch-highlight]`
          )
        )
        .find(Boolean)
      if (target) {
        const bounds = target.getBoundingClientRect()
        const viewport = root.getBoundingClientRect()
        const header =
          root.querySelector('thead')?.getBoundingClientRect().height ?? 0
        // FLIP transforms describe the old visual position; scroll to the final layout.
        const transform = getComputedStyle(target).transform
        const offset =
          transform === 'none' ? 0 : new DOMMatrixReadOnly(transform).m42
        const top = bounds.top - offset
        const bottom = top + bounds.height
        const delta =
          top < viewport.top + header
            ? top - viewport.top - header
            : bottom > viewport.bottom
              ? bottom - viewport.bottom
              : 0
        if (delta)
          root.scrollTo({
            top: root.scrollTop + delta,
            behavior: reduced ? 'instant' : 'smooth',
          })
      }
    }
    measure()
    const observer = new MutationObserver(measure)
    observer.observe(root, {
      subtree: true,
      childList: true,
      attributes: true,
      attributeFilter: ['data-switch-highlight'],
    })
    observerRef.current = observer
  }, [])
  useLayoutEffect(() => {
    if (!motion.version) {
      if (processed.current.size) {
        processed.current.clear()
        newest.current = []
        for (const timer of timers.current.values()) clearTimeout(timer)
        timers.current.clear()
        setHighlighted([])
      }
      return
    }
    const changed = motion.ids.filter(
      (id) =>
        processed.current.get(id) !== (motion.changes?.[id] ?? motion.version)
    )
    if (!changed.length) return
    newest.current = changed
    for (const id of changed)
      processed.current.set(id, motion.changes?.[id] ?? motion.version)
    setHighlighted((current) => [...new Set([...current, ...changed])])
    const duration = Number.parseFloat(
      getComputedStyle(
        rootRef.current ?? document.documentElement
      ).getPropertyValue('--duration-collection-highlight')
    )
    for (const id of changed) {
      clearTimeout(timers.current.get(id))
      timers.current.set(
        id,
        setTimeout(() => {
          timers.current.delete(id)
          setHighlighted((current) => current.filter((value) => value !== id))
        }, duration)
      )
    }
  }, [motion])
  useEffect(
    () => () => {
      observerRef.current?.disconnect()
      for (const timer of timers.current.values()) clearTimeout(timer)
    },
    []
  )
  return { container, highlighted }
}
