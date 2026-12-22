import { useEffect, useRef, useState } from 'react'
import Cropper, { type Area, type MediaSize } from 'react-easy-crop'
import { alignCrop, type AlignmentGuide } from './alignment'
import 'react-easy-crop/react-easy-crop.css'

export function FixedCropper({
  source,
  label,
  aspect,
  zoom,
  onZoomChange,
  onAreaChange,
  onMediaLoaded,
  onError,
  resetVersion,
  disabled,
}: {
  source: string
  label: string
  aspect?: number
  zoom: number
  onZoomChange: (zoom: number) => void
  onAreaChange: (area: Area) => void
  onMediaLoaded: (size: MediaSize) => void
  onError: () => void
  resetVersion: number
  disabled: boolean
}) {
  const host = useRef<HTMLDivElement>(null)
  const [bounds, setBounds] = useState({ width: 0, height: 0, inset: 24 })
  const [media, setMedia] = useState<MediaSize>()
  const [crop, setCrop] = useState({ x: 0, y: 0 })
  const [guides, setGuides] = useState<AlignmentGuide[]>([])
  const interacted = useRef(false)
  const keyboard = useRef(false)
  useEffect(() => {
    const node = host.current
    if (!node) return
    const measure = () =>
      setBounds({
        width: node.clientWidth,
        height: node.clientHeight,
        inset:
          parseFloat(getComputedStyle(node).getPropertyValue('--space-24')) ||
          24,
      })
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(node)
    return () => observer.disconnect()
  }, [])
  useEffect(() => {
    interacted.current = false
    setCrop({ x: 0, y: 0 })
    setGuides([])
  }, [aspect, resetVersion])
  const ratio = aspect ?? (media ? media.naturalWidth / media.naturalHeight : 1)
  const width = Math.max(
    1,
    Math.min(
      bounds.width - 2 * bounds.inset,
      (bounds.height - 2 * bounds.inset) * ratio
    )
  )
  const frame = { width, height: width / ratio }
  const fit = media
    ? Math.min(
        1,
        bounds.width / media.naturalWidth,
        bounds.height / media.naturalHeight
      )
    : 1
  const rendered = {
    width: (media?.naturalWidth ?? 1) * fit,
    height: (media?.naturalHeight ?? 1) * fit,
  }
  const baseZoom = media
    ? Math.max(frame.width / rendered.width, frame.height / rendered.height)
    : 1
  const actualZoom = baseZoom * zoom
  return (
    <div ref={host} className="image-fixed-cropper">
      {bounds.width > 0 && (
        <Cropper
          image={source}
          crop={crop}
          aspect={ratio}
          cropSize={frame}
          objectFit="contain"
          zoom={actualZoom}
          minZoom={baseZoom}
          maxZoom={baseZoom * 5}
          zoomSpeed={baseZoom}
          onZoomChange={(value) =>
            onZoomChange(Math.max(1, Math.min(5, value / baseZoom)))
          }
          onCropChange={(point) => {
            if (!media || !interacted.current || keyboard.current) {
              setGuides([])
              setCrop(point)
              return
            }
            const aligned = alignCrop(
              point,
              {
                width: rendered.width * actualZoom,
                height: rendered.height * actualZoom,
              },
              frame
            )
            setCrop(aligned.position)
            setGuides(aligned.guides)
          }}
          onInteractionStart={({ source }) => {
            interacted.current = true
            keyboard.current = source === 'keyboard'
          }}
          onMediaLoaded={(size) => {
            setMedia(size)
            onMediaLoaded(size)
          }}
          onCropAreaChange={(_, pixels) => onAreaChange(pixels)}
          onWheelRequest={() => !disabled}
          onTouchRequest={() => !disabled}
          cropperProps={{ role: 'region', 'aria-label': label }}
          showGrid
          restrictPosition
          roundCropAreaPixels
          disableAutomaticStylesInjection
          mediaProps={{ alt: label, onError }}
        />
      )}
      <div
        className="image-crop-guides"
        aria-hidden="true"
        style={{ width: frame.width, height: frame.height }}
      >
        {guides.map((guide) => (
          <span
            key={guide}
            className={`image-crop-alignment image-crop-alignment-${guide}`}
            data-guide={guide}
          />
        ))}
      </div>
    </div>
  )
}
