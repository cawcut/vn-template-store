export type CropPoint = { x: number; y: number }
export type CropSize = { width: number; height: number }
export type AlignmentGuide =
  | 'center-x'
  | 'center-y'
  | 'left'
  | 'right'
  | 'top'
  | 'bottom'

/** Snap within four display pixels, independently of source resolution. */
export function alignCrop(point: CropPoint, image: CropSize, frame: CropSize) {
  const guides: AlignmentGuide[] = []
  function axis(
    value: number,
    extent: number,
    center: AlignmentGuide,
    positive: AlignmentGuide,
    negative: AlignmentGuide
  ) {
    const limit = Math.max(0, extent / 2)
    const candidates: Array<[number, AlignmentGuide]> = [[0, center]]
    if (limit > 0.5) candidates.push([limit, positive], [-limit, negative])
    const nearest = candidates.reduce((best, candidate) =>
      Math.abs(value - candidate[0]) < Math.abs(value - best[0])
        ? candidate
        : best
    )
    if (Math.abs(value - nearest[0]) <= 4) {
      guides.push(nearest[1])
      return nearest[0]
    }
    return Math.max(-limit, Math.min(limit, value))
  }
  return {
    position: {
      x: axis(point.x, image.width - frame.width, 'center-x', 'left', 'right'),
      y: axis(
        point.y,
        image.height - frame.height,
        'center-y',
        'top',
        'bottom'
      ),
    },
    guides,
  }
}
