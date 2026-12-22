import { useEffect, useState, type RefObject } from 'react'

const overscan = 3
const initialViewport = { width: 0, height: 0, offset: 0, columns: 6, gap: 24 }

export function useTemplateViewport(
  scrollArea: RefObject<HTMLDivElement | null>,
  grid: RefObject<HTMLDivElement | null>,
  desktopColumns = 6
) {
  const [viewport, setViewport] = useState(initialViewport)

  // The scroll container belongs to the parent layout. Subscribe after its
  // ref is attached, including a cold start on the templates route.
  useEffect(() => {
    const area = scrollArea.current
    const content = grid.current
    if (!area || !content) return
    let frame = 0

    function measure() {
      if (!area || !content) return
      const compact = window.matchMedia('(max-width: 600px)').matches
      const medium = window.matchMedia('(max-width: 960px)').matches
      const next = {
        width: content.clientWidth,
        height: area.clientHeight,
        offset:
          area.getBoundingClientRect().top -
          content.getBoundingClientRect().top,
        columns: compact ? 2 : medium ? 3 : desktopColumns,
        gap: compact ? 16 : 24,
      }
      const rowSize =
        Math.ceil(
          (((next.width - (next.columns - 1) * next.gap) / next.columns) * 16) /
            9
        ) +
        36 +
        next.gap
      setViewport((previous) =>
        previous.width === next.width &&
        previous.height === next.height &&
        Math.floor(previous.offset / rowSize) ===
          Math.floor(next.offset / rowSize) &&
        previous.columns === next.columns &&
        previous.gap === next.gap
          ? previous
          : next
      )
    }

    function scheduleMeasure() {
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(measure)
    }

    const observer = new ResizeObserver(scheduleMeasure)
    observer.observe(area)
    observer.observe(content)
    if (content.parentElement) observer.observe(content.parentElement)
    area.addEventListener('scroll', scheduleMeasure, { passive: true })
    window.addEventListener('resize', scheduleMeasure)
    measure()
    return () => {
      observer.disconnect()
      cancelAnimationFrame(frame)
      area.removeEventListener('scroll', scheduleMeasure)
      window.removeEventListener('resize', scheduleMeasure)
    }
  }, [scrollArea, grid, desktopColumns])

  const columnWidth =
    (viewport.width - (viewport.columns - 1) * viewport.gap) / viewport.columns
  const coverHeight = viewport.width ? Math.ceil((columnWidth * 16) / 9) : 320
  const rowHeight = coverHeight + 36 + viewport.gap
  return {
    width: viewport.width,
    columns: viewport.columns,
    gap: viewport.gap,
    coverHeight,
    rowHeight,
    start: Math.max(0, Math.floor(viewport.offset / rowHeight) - overscan),
    end: Math.max(
      overscan,
      Math.ceil((viewport.offset + viewport.height) / rowHeight) + overscan
    ),
  }
}
