/** Stable across renders, reloads and devices; five reusable pastel palettes. */
export function topicGradientIndex(seed: string): number {
  let hash = 2166136261
  for (const character of seed.normalize('NFC')) {
    hash = Math.imul(hash ^ character.codePointAt(0)!, 16777619)
  }
  return (hash >>> 0) % 5
}
