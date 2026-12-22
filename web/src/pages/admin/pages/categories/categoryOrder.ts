import type { Category } from '../../api/client'

// Move relative to the target in the full list, including filtered-out rows.
export function reorderCategories(
  items: Category[],
  keys: Set<string | number>,
  targetKey: string | number,
  position: 'before' | 'after' | 'on'
): Category[] {
  if (position === 'on' || keys.has(targetKey)) return items
  const moved = items.filter((item) => keys.has(item.id))
  const remaining = items.filter((item) => !keys.has(item.id))
  const target = remaining.findIndex((item) => item.id === targetKey)
  if (!moved.length || target < 0) return items
  remaining.splice(target + (position === 'after' ? 1 : 0), 0, ...moved)
  return remaining.every((item, index) => item.id === items[index].id)
    ? items
    : remaining
}
