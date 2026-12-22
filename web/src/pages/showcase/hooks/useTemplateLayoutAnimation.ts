import { useLayoutEffect, useRef, type RefObject } from 'react'

// A single, subtle grid transition at column breakpoints. Width-only resize
// follows the pointer directly, without scaling text or moving cards across rows.
export function useTemplateLayoutAnimation(
  grid: RefObject<HTMLDivElement | null>,
  columns: number
) {
  const previousColumns = useRef(columns)
  useLayoutEffect(() => {
    const changed = previousColumns.current !== columns
    previousColumns.current = columns
    const element = grid.current
    if (
      !changed ||
      !element ||
      !element.querySelector('[data-template-id]') ||
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    )
      return
    element.classList.remove('showcase-grid-reflow')
    // Restart only when the column count changes, never for each resized pixel.
    void element.offsetWidth
    element.classList.add('showcase-grid-reflow')
    const finish = () => element.classList.remove('showcase-grid-reflow')
    element.addEventListener('animationend', finish, { once: true })
    return () => {
      element.removeEventListener('animationend', finish)
      finish()
    }
  }, [grid, columns])
}
