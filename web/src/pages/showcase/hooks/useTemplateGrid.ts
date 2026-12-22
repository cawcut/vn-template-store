import { useEffect, useMemo, useRef, useState } from 'react'
import type { Template } from '../../../api/showcase'
import { mediaFor } from '../../../utils/templateMedia'
import { packTemplateRows } from '../lib/templateRows'
import { useShowcase } from '../layout/ShowcaseContext'
import { useTemplateViewport } from './useTemplateViewport'
import { useTemplateLayoutAnimation } from './useTemplateLayoutAnimation'
export function useTemplateGrid(
  items: Template[],
  {
    showSkeleton,
    listKey,
    pending,
    eager,
  }: {
    showSkeleton: boolean
    listKey: string
    pending: boolean
    eager: boolean
  }
) {
  const { scrollArea } = useShowcase()
  const grid = useRef<HTMLDivElement>(null)
  const viewport = useTemplateViewport(scrollArea, grid)
  useTemplateLayoutAnimation(grid, viewport.columns)
  const [wideCovers, setWideCovers] = useState<ReadonlySet<string>>(new Set())
  const [focusedTemplate, setFocusedTemplate] = useState<number>()
  const [activeVideo, setActiveVideo] = useState<number>()
  useEffect(() => setActiveVideo(undefined), [listKey, pending])
  const rows = useMemo(
    () =>
      showSkeleton
        ? []
        : packTemplateRows(items, viewport.columns, (template) =>
            wideCovers.has(mediaFor(template).cover)
          ),
    [items, showSkeleton, viewport.columns, wideCovers]
  )
  const focusedRow = rows.findIndex((row) =>
    row.some((item) => item.id === focusedTemplate)
  )
  const start = Math.min(viewport.start, Math.max(0, rows.length - 1))
  const end = !viewport.width
    ? rows.length
    : Math.min(rows.length, Math.max(start + 1, viewport.end))
  const visibleRows = new Set(
    Array.from({ length: end - start }, (_, index) => start + index)
  )
  if (focusedRow >= 0) visibleRows.add(focusedRow)
  const firstScreenRows = eager
    ? Math.ceil(
        (scrollArea.current?.clientHeight ?? 900) / viewport.rowHeight
      ) + 1
    : 0
  return {
    grid,
    viewport,
    rows,
    visibleRows,
    wideCovers,
    setWideCovers,
    setFocusedTemplate,
    activeVideo,
    setActiveVideo,
    firstScreenRows,
  }
}
