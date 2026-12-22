export function moveContent<T extends { id: number }>(
  items: T[],
  keys: Set<string | number>,
  target: number | 'top' | 'bottom',
  position: 'before' | 'after' = 'before'
): T[] {
  const moved = items.filter((item) => keys.has(item.id))
  if (!moved.length || keys.has(target)) return items
  const remaining = items.filter((item) => !keys.has(item.id))
  const index =
    target === 'top'
      ? 0
      : target === 'bottom'
        ? remaining.length
        : remaining.findIndex((item) => item.id === target)
  if (index < 0) return items
  remaining.splice(
    index + (typeof target === 'number' && position === 'after' ? 1 : 0),
    0,
    ...moved
  )
  return remaining.every((item, i) => item.id === items[i].id)
    ? items
    : remaining
}

export const isHot = (item: { featured?: boolean }) => item.featured === true

export function hotFirst<T extends { featured?: boolean }>(items: T[]): T[] {
  return [...items.filter(isHot), ...items.filter((item) => !isHot(item))]
}

export function validHotOrder(items: { featured?: boolean }[]): boolean {
  let nonHot = false
  return items.every((item) => {
    if (!isHot(item)) nonHot = true
    return !nonHot || !isHot(item)
  })
}

/** Move only inside the selected Hot group, preserving the other group's order. */
export function moveCollections<T extends { id: number; featured?: boolean }>(
  items: T[],
  keys: Set<number>,
  target: number | 'top' | 'bottom'
): T[] {
  const selected = items.filter((item) => keys.has(item.id))
  if (
    !selected.length ||
    selected.some((item) => isHot(item) !== isHot(selected[0]))
  )
    return items
  const hot = isHot(selected[0])
  const group = items.filter((item) => isHot(item) === hot)
  const moved = moveContent(group, keys, target)
  if (moved === group) return items
  let index = 0
  return items.map((item) => (isHot(item) === hot ? moved[index++] : item))
}
