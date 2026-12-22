import { useEffect, useState } from 'react'

export function useFileDetails(
  file?: File | null,
  url = '',
  kind: 'image' | 'video' | 'file' = 'image'
) {
  const [details, setDetails] = useState<{
    source: File | string
    pixels?: string
    size?: number
  }>()
  const source = file ?? url
  useEffect(() => {
    if (!source) return
    let active = true
    const controller = new AbortController()
    const imageUrl = file ? URL.createObjectURL(file) : url
    const update = (patch: { pixels?: string; size?: number }) => {
      if (active)
        setDetails((previous) => ({
          ...(previous?.source === source ? previous : { source }),
          ...patch,
        }))
    }
    const preview = kind === 'image' ? new window.Image() : null
    const video = kind === 'video' ? document.createElement('video') : null
    if (video) {
      video.preload = 'metadata'
      video.onloadedmetadata = () =>
        update({ pixels: `${video.videoWidth} × ${video.videoHeight} px` })
      video.src = imageUrl
    }
    if (preview) {
      preview.onload = () =>
        update({
          pixels: `${preview.naturalWidth} × ${preview.naturalHeight} px`,
        })
      preview.src = imageUrl
    }
    if (
      !file &&
      url &&
      new URL(url, window.location.href).origin === window.location.origin
    ) {
      void fetch(url, { method: 'HEAD', signal: controller.signal })
        .then((response) => {
          const size = response.headers.get('content-length')
          if (response.ok && size !== null && Number(size) > 0)
            update({ size: Number(size) })
        })
        .catch(() => {})
    }
    return () => {
      active = false
      controller.abort()
      if (preview) preview.onload = null
      if (video) {
        video.onloadedmetadata = null
        video.removeAttribute('src')
        video.load()
      }
      if (file) URL.revokeObjectURL(imageUrl)
    }
  }, [source, file, url, kind])
  let name = file?.name ?? ''
  if (!name && url) {
    try {
      name = decodeURIComponent(
        new URL(url, window.location.href).pathname.split('/').pop() ?? ''
      )
    } catch {
      /* Keep unknown filenames empty. */
    }
  }
  return {
    name,
    format: name.includes('.')
      ? name.split('.').pop()?.toUpperCase()
      : file?.type.split('/').pop()?.toUpperCase(),
    size: file?.size ?? (details?.source === source ? details.size : undefined),
    pixels: details?.source === source ? details.pixels : undefined,
  }
}
