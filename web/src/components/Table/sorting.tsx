import { useState } from 'react'
import { ArrowUp, ArrowDown } from 'lucide-react'
import { Button, type SortDescriptor } from 'react-aria-components'
import { Icon } from '../Icon'
import './styles.css'
export type TableColumn<T = unknown> = {
  id: string
  label: string
  sort?: boolean
  value?: (item: T) => unknown
}
export function useTableSort<T>(columns: TableColumn<T>[]) {
  const [descriptor, setDescriptor] = useState<SortDescriptor>()
  function change(column: string) {
    if (!columns.find((item) => item.id === column)?.sort) return
    setDescriptor((current) => ({
      column,
      direction:
        current?.column === column && current.direction === 'descending'
          ? 'ascending'
          : 'descending',
    }))
  }
  function sorted(items: T[]) {
    const column = columns.find((item) => item.id === descriptor?.column)
    if (!descriptor || !column) return items
    return [...items].sort((a, b) => {
      const value = (item: T) =>
        column.value
          ? column.value(item)
          : (item as Record<string, unknown>)[column.id]
      const left = value(a),
        right = value(b)
      const n1 = Number(left),
        n2 = Number(right)
      const result =
        !Number.isNaN(n1) && !Number.isNaN(n2)
          ? n1 - n2
          : String(left ?? '')
              .toLowerCase()
              .localeCompare(String(right ?? '').toLowerCase())
      return descriptor.direction === 'ascending' ? result : -result
    })
  }
  return { descriptor, change, sorted }
}
export function SortLabel({
  column,
  descriptor,
}: {
  column: Pick<TableColumn, 'id' | 'label' | 'sort'>
  descriptor?: SortDescriptor
}) {
  const active = descriptor?.column === column.id
  return (
    <span className="table-sort-label" data-active={active || undefined}>
      {column.label}
      {column.sort && (
        <Icon
          className="table-sort-icon"
          icon={
            active && descriptor.direction === 'ascending' ? ArrowUp : ArrowDown
          }
        />
      )}</span>
  )
}
export function SortHeader({
  column,
  descriptor,
  onSort,
  isDisabled,
}: {
  column: Pick<TableColumn, 'id' | 'label' | 'sort'>
  descriptor?: SortDescriptor
  onSort: (id: string) => void
  isDisabled?: boolean
}) {
  const active = descriptor?.column === column.id
  return (
    <th aria-sort={active ? descriptor.direction : undefined}>
      {column.sort ? (
        <Button
          className="table-sort-button"
          isDisabled={isDisabled}
          onPress={() => onSort(column.id)}
        >
          <SortLabel column={column} descriptor={descriptor} />
        </Button>
      ) : (
        column.label
      )}
    </th>
  )
}
