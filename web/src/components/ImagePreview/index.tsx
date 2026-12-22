import { translate as tr, useT } from '../../i18n/runtime'
import { Image } from '../Image'
import { previewSource } from '../../utils/mediaSource'
import { lazy, Suspense, useState, type ReactNode } from 'react'
import { Button } from 'react-aria-components'
import './styles.css'

const ImageLightbox = lazy(() => import('./Lightbox'))
export function ImagePreview({
  src,
  alt,
  onError,
  fallback,
}: {
  src: string
  alt: string
  onError?: () => void
  fallback?: ReactNode
}) {
  const tr = useT()

  const imageSrc =
    typeof window === 'undefined'
      ? src
      : previewSource(src, window.location.href, import.meta.env.DEV)
  const [open, setOpen] = useState(false)
  const [portalRoot, setPortalRoot] = useState<HTMLDivElement | null>(null)
  return (
    <>
      <Button
        className="admin-image-preview-trigger"
        aria-label={tr('common.media.previewAlt', { alt: alt })}
        onPress={() => setOpen(true)}
      >
        <Image
          className="template-file-media"
          fallback={fallback}
          src={imageSrc}
          alt={alt}
          onError={onError}
        />
      </Button>
      <div ref={setPortalRoot} className="admin-image-preview-portal" />
      {open && portalRoot && (
        <Suspense fallback={null}>
          <ImageLightbox
            src={imageSrc}
            alt={alt}
            portalRoot={portalRoot}
            onClose={() => setOpen(false)}
          />
        </Suspense>
      )}
    </>
  )
}
