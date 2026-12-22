import './styles.css'
import { useRef, type ReactNode, type PointerEvent } from 'react'

/** Pointer dragging at the visible grip; the nested Aria button handles keyboard dragging. */
export function PointerSortHandle({
  id,
  selected,
  disabled,
  onMove,
  children,
}: {
  id: number
  selected: Set<number>
  disabled: boolean
  onMove: (
    ids: Set<number>,
    target: number,
    position: 'before' | 'after'
  ) => void
  children: ReactNode
}) {
  const drag = useRef<{
    x: number
    y: number
    ids: Set<number>
    table: HTMLTableElement
    sourceRow: HTMLElement | null
    nativeDraggable: string | null
  } | null>(null)
  const highlight = useRef<HTMLElement | null>(null)
  function clear() {
    const source = drag.current
    if (source?.sourceRow) {
      if (source.nativeDraggable === null)
        source.sourceRow.removeAttribute('draggable')
      else source.sourceRow.setAttribute('draggable', source.nativeDraggable)
    }
    highlight.current?.removeAttribute('data-pointer-drop')
    highlight.current = null
    drag.current = null
  }
  function target(event: PointerEvent) {
    const row = document
      .elementFromPoint(event.clientX, event.clientY)
      ?.closest<HTMLElement>('tr[data-key]')
    if (!row || row.closest('table') !== drag.current?.table) return
    return row
  }
  return (
    <span
      className="admin-sort-pointer-handle"
      onPointerDownCapture={(event) => {
        if (disabled || event.button !== 0) return
        const table = event.currentTarget.closest('table')
        if (!table) return
        event.preventDefault()
        event.stopPropagation()
        event.currentTarget
          .querySelector<HTMLButtonElement>('button')
          ?.focus({ preventScroll: true })
        const sourceRow = event.currentTarget.closest<HTMLElement>('tr')
        const nativeDraggable = sourceRow?.getAttribute('draggable') ?? null
        // Pointer grips own their gesture; do not also start the row's native drag.
        sourceRow?.setAttribute('draggable', 'false')
        drag.current = {
          x: event.clientX,
          y: event.clientY,
          ids: selected.has(id) ? new Set(selected) : new Set([id]),
          table,
          sourceRow,
          nativeDraggable,
        }
        event.currentTarget.setPointerCapture(event.pointerId)
      }}
      onPointerMove={(event) => {
        if (!drag.current) return
        const row = target(event)
        if (highlight.current !== row) {
          highlight.current?.removeAttribute('data-pointer-drop')
          highlight.current = row ?? null
        }
        if (row)
          row.dataset.pointerDrop =
            event.clientY <
            row.getBoundingClientRect().top +
              row.getBoundingClientRect().height / 2
              ? 'before'
              : 'after'
      }}
      onPointerUp={(event) => {
        const current = drag.current
        if (!current) return
        event.preventDefault()
        event.stopPropagation()
        const row = target(event)
        const moved =
          Math.hypot(event.clientX - current.x, event.clientY - current.y) > 4
        const position =
          row &&
          event.clientY <
            row.getBoundingClientRect().top +
              row.getBoundingClientRect().height / 2
            ? 'before'
            : 'after'
        const targetId = Number(row?.dataset.key)
        clear()
        if (!disabled && moved && row && Number.isFinite(targetId))
          onMove(current.ids, targetId, position)
      }}
      onPointerCancel={clear}
      onLostPointerCapture={clear}
      onClick={(event) => {
        event.preventDefault()
        event.stopPropagation()
      }}
    >
      {children}
    </span>
  )
}
