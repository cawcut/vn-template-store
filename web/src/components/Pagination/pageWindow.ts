export function pageWindow(
  current: number,
  total: number
): (number | string)[] {
  const pages = new Set([1, total, current - 1, current, current + 1])
  const ordered = [...pages]
    .filter((page) => page > 0 && page <= total)
    .sort((a, b) => a - b)
  const result: (number | string)[] = []
  ordered.forEach((page, index) => {
    if (index && page - ordered[index - 1] > 1) result.push(`gap-${page}`)
    result.push(page)
  })
  return result
}
