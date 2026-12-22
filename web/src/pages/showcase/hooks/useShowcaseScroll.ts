import { useLayoutEffect, useRef, type RefObject } from 'react'

// Restore after asynchronous grids have enough height, rather than letting
// the browser clamp a remembered position while a skeleton is still visible.
export function useShowcaseScroll(
  area: RefObject<HTMLDivElement | null>,
  key: string
) {
  const positions = useRef(new Map<string, number>())
  useLayoutEffect(() => {
    const viewport = area.current
    if (!viewport) return
    const target = positions.current.get(key) ?? 0
    let restoring = target > 0
    let frame = 0
    const restore = () => {
      if (!restoring) return
      if (viewport.scrollHeight - viewport.clientHeight >= target) {
        viewport.scrollTop = target
        restoring = false
      }
    }
    const schedule = () => {
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(restore)
    }
    const save = () => {
      if (!restoring) positions.current.set(key, viewport.scrollTop)
    }
    const cancel = () => {
      restoring = false
      save()
    }
    if (!target) viewport.scrollTop = 0
    else restore()
    const resize = new ResizeObserver(schedule)
    resize.observe(viewport)
    const changes = new MutationObserver(() => {
      if (viewport.firstElementChild) resize.observe(viewport.firstElementChild)
      schedule()
    })
    if (viewport.firstElementChild) resize.observe(viewport.firstElementChild)
    changes.observe(viewport, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ['style', 'aria-busy'],
    })
    viewport.addEventListener('scroll', save, { passive: true })
    viewport.addEventListener('wheel', cancel, { passive: true })
    viewport.addEventListener('touchstart', cancel, { passive: true })
    viewport.addEventListener('keydown', cancel)
    return () => {
      cancelAnimationFrame(frame)
      changes.disconnect()
      resize.disconnect()
      viewport.removeEventListener('scroll', save)
      viewport.removeEventListener('wheel', cancel)
      viewport.removeEventListener('touchstart', cancel)
      viewport.removeEventListener('keydown', cancel)
    }
  }, [area, key])
}
