import { useShowcase } from '../../layout/ShowcaseContext'
import type { CSSProperties, Dispatch, RefObject, SetStateAction } from 'react'
import { useLocation } from 'react-router-dom'
import type { Template } from '../../../../api/showcase'
import type { useTemplateViewport } from '../../hooks/useTemplateViewport'
import { TemplateCard } from './TemplateCard'

interface TemplateGridProps {
  grid: RefObject<HTMLDivElement | null>
  rows: Template[][]
  viewport: ReturnType<typeof useTemplateViewport>
  pending: boolean
  showSkeleton: boolean
  visibleRows: Set<number>
  wideCovers: ReadonlySet<string>
  setWideCovers: Dispatch<SetStateAction<ReadonlySet<string>>>
  setFocusedTemplate: (id: number | undefined) => void
  activeVideo: number | undefined
  setActiveVideo: (id: number | undefined) => void
  firstScreenRows: number
  suffix: string
  standalone?: boolean
}
export function TemplateGrid({
  grid,
  rows,
  viewport,
  pending,
  showSkeleton,
  visibleRows,
  wideCovers,
  setWideCovers,
  setFocusedTemplate,
  activeVideo,
  setActiveVideo,
  firstScreenRows,
  suffix,
  standalone = false,
}: TemplateGridProps) {
  const location = useLocation()
  const { searchQuery } = useShowcase()
  const sourceParams = new URLSearchParams(location.search)
  if (searchQuery.trim()) sourceParams.set('q', searchQuery.trim())
  const returnTo =
    location.pathname + (sourceParams.size ? `?${sourceParams}` : '')
  return (
    <div
      className="showcase-grid"
      ref={grid}
      aria-busy={pending || showSkeleton}
      style={
        {
          height: rows.length
            ? rows.length * viewport.rowHeight - viewport.gap
            : 0,
          '--showcase-column-count': viewport.columns,
          '--showcase-row-gap': `${viewport.gap}px`,
          '--showcase-cover-height': `${viewport.coverHeight}px`,
        } as CSSProperties
      }
    >
      {[...visibleRows]
        .sort((a, b) => a - b)
        .map((index) => (
          <div
            className="showcase-row"
            key={index}
            style={{ top: index * viewport.rowHeight }}
          >
            {rows[index].map((template, column) => (
              <TemplateCard
                position={index * viewport.columns + column + 1}
                standalone={standalone}
                key={template.id}
                template={template}
                wideCovers={wideCovers}
                setWideCovers={setWideCovers}
                setFocusedTemplate={setFocusedTemplate}
                activeVideo={
                  activeVideo === template.id ? activeVideo : undefined
                }
                setActiveVideo={setActiveVideo}
                eager={index < firstScreenRows}
                suffix={suffix}
                returnTo={standalone ? '' : returnTo}
              />
            ))}
          </div>
        ))}
    </div>
  )
}
