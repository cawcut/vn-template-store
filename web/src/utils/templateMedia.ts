import type { Template } from '../api/showcase'
import { previewSource } from './mediaSource'

export function mediaFor(template: Template, resolveLocal = true) {
  const resolve = (src: string) =>
    !resolveLocal || typeof window === 'undefined'
      ? src
      : previewSource(src, window.location.href, import.meta.env.DEV)
  template = {
    ...template,
    cover_url: resolve(template.cover_url),
    preview_url: resolve(template.preview_url),
  }
  const isVideo = (url: string) =>
    /\.(mp4|webm|mov|m4v|ogv)(?:[?#]|$)/i.test(url)
  const same = template.cover_url === template.preview_url
  return {
    cover: isVideo(template.cover_url) ? '' : template.cover_url,
    video: same && !isVideo(template.preview_url) ? '' : template.preview_url,
  }
}
