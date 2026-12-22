import {
  acquireImage,
  canCacheImage,
  imageSource,
} from '../../../components/Image/cache'

// Keep a bounded set of decoded covers alive across category switches.
// HTTP cache stores bytes; these image references also help retain decoded pixels.
export function createTemplateCoverCache() {
  const entries = new Map<
    string,
    { image: HTMLImageElement; ready: Promise<void> }
  >()
  function load(url: string) {
    const existing = entries.get(url)
    if (existing) {
      entries.delete(url)
      entries.set(url, existing)
      return existing.ready
    }
    const source = imageSource(url)
    const image = new Image()
    image.decoding = 'async'
    const resource = canCacheImage(source) ? acquireImage(source) : undefined
    const ready = (
      resource
        ? resource.ready.then((cached) => {
            image.src = cached.url
            return image.decode()
          })
        : (() => {
            image.src = source
            return image.decode()
          })()
    )
      .catch(() => {
        if (entries.get(url)?.image === image) entries.delete(url)
      })
      .finally(() => resource?.release())
    entries.set(url, { image, ready })
    while (entries.size > 48) entries.delete(entries.keys().next().value!)
    return ready
  }
  return {
    async prepare(urls: string[]) {
      let timer: ReturnType<typeof setTimeout> | undefined
      try {
        // Broken or slow media must never block navigation indefinitely.
        await Promise.race([
          Promise.all([...new Set(urls.filter(Boolean))].map(load)),
          new Promise<void>((resolve) => {
            timer = setTimeout(resolve, 1500)
          }),
        ])
      } finally {
        clearTimeout(timer)
      }
      return [...entries]
        .filter(
          ([, entry]) =>
            entry.image.complete &&
            entry.image.naturalWidth > entry.image.naturalHeight * 1.3
        )
        .map(([url]) => url)
    },
  }
}
