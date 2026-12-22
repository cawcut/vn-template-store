/** Preserve source order, filling single-column gaps in linear time. */
export function packTemplateRows<T>(
  items: readonly T[],
  columns: number,
  isWide: (item: T) => boolean
): T[][] {
  const spans = items.map((item) => (isWide(item) ? 2 : 1))
  const used = new Uint8Array(items.length)
  const rows: T[][] = []
  let first = 0,
    narrow = 0,
    remaining = items.length
  while (remaining) {
    const row: T[] = []
    let available = Math.max(2, columns)
    while (available) {
      while (first < items.length && used[first]) first++
      let index = first
      if (available === 1) {
        while (narrow < items.length && (used[narrow] || spans[narrow] !== 1))
          narrow++
        index = narrow
      }
      if (index >= items.length) break
      used[index] = 1
      remaining--
      available -= spans[index]
      row.push(items[index])
    }
    rows.push(row)
  }
  return rows
}
