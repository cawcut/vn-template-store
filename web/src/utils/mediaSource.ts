const loopback = new Set(['localhost', '127.0.0.1', '[::1]'])

function localStoreHost(host: string) {
  if (loopback.has(host)) return true
  const octets = host.split('.').map(Number)
  if (
    octets.length !== 4 ||
    octets.some((value) => !Number.isInteger(value) || value < 0 || value > 255)
  )
    return false
  return (
    octets[0] === 10 ||
    (octets[0] === 192 && octets[1] === 168) ||
    (octets[0] === 172 && octets[1] >= 16 && octets[1] <= 31)
  )
}

/** Dev-only: use the local proxy even when PUBLIC_URL contains an old LAN IP. */
export function previewSource(
  src: string,
  pageUrl: string,
  development: boolean
): string {
  if (!development) return src
  try {
    const page = new URL(pageUrl)
    const image = new URL(src, page)
    if (
      loopback.has(page.hostname) &&
      localStoreHost(image.hostname) &&
      image.port === '3000' &&
      image.pathname.startsWith('/files/') &&
      /^https?:$/.test(image.protocol)
    ) {
      return `${page.origin}${image.pathname}${image.search}${image.hash}`
    }
  } catch {
    /* Leave unsupported URLs unchanged for the browser to handle. */
  }
  return src
}
