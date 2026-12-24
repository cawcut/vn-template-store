import { translate as tr, useT } from '../../i18n/runtime'
import { previewSource } from '../../utils/mediaSource'

type ImageResource = {
  url: string
  image: HTMLImageElement
}
type Entry = {
  users: number
  bytes: number
  resource?: ImageResource
  ready: Promise<ImageResource>
}
const entries = new Map<string, Entry>()
const maxEntries = 48
const maxBytes = 64 * 1024 * 1024

export function imageSource(src: string, resolveLocal = true) {
  if (typeof window === 'undefined') return src
  const source = resolveLocal
    ? previewSource(src, window.location.href, import.meta.env.DEV)
    : src
  try {
    return new URL(source, window.location.href).href
  } catch {
    return source
  }
}

export function canCacheImage(src: string) {
  if (typeof window === 'undefined' || !src) return false
  try {
    const url = new URL(src, window.location.href)
    return (
      /^https?:$/.test(url.protocol) && url.origin === window.location.origin
    )
  } catch {
    return false
  }
}

function trim() {
  let bytes = [...entries.values()].reduce((sum, entry) => sum + entry.bytes, 0)
  for (const [key, entry] of entries) {
    if (entries.size <= maxEntries && bytes <= maxBytes) break
    // A mounted image must keep its object URL alive, even under pressure.
    if (entry.users || !entry.resource) continue
    entries.delete(key)
    bytes -= entry.bytes
    URL.revokeObjectURL(entry.resource.url)
  }
}

export function cachedImage(src: string) {
  return entries.get(src)?.resource
}

/** Share the request, bytes and decoded cover between lists and modal images. */
export function acquireImage(src: string) {
  let entry = entries.get(src)
  if (entry) {
    entries.delete(src)
    entries.set(src, entry)
  } else {
    const next: Entry = { users: 0, bytes: 0, ready: undefined! }
    next.ready = (async () => {
      const response = await fetch(src, { cache: 'force-cache' })
      if (!response.ok)
        throw new Error(
          tr('common.error.imageRequestFailedStatus', {
            status: response.status,
          })
        )
      const blob = await response.blob()
      const url = URL.createObjectURL(blob)
      const image = new window.Image()
      image.src = url
      try {
        await image.decode()
      } catch (error) {
        URL.revokeObjectURL(url)
        throw error
      }
      next.bytes = blob.size
      next.resource = { url, image }
      trim()
      return next.resource
    })().catch((error: unknown) => {
      if (entries.get(src) === next) entries.delete(src)
      throw error
    })
    entry = next
    entries.set(src, entry)
  }
  entry.users++
  let released = false
  return {
    ready: entry.ready,
    release() {
      if (released) return
      released = true
      entry.users--
      trim()
    },
  }
}
