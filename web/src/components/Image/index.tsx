import { useHydrated } from '../../hooks/useHydrated'
import {
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
  type ImgHTMLAttributes,
} from 'react'
import { imageSource } from './cache'
import './styles.css'
export type ImageProps = Omit<
  ImgHTMLAttributes<HTMLImageElement>,
  'width' | 'height'
> & {
  width?: CSSProperties['width']
  height?: CSSProperties['height']
  objectFit?: CSSProperties['objectFit']
  fallback?: ReactNode
}
/** Native URLs let the preload scanner discover covers before JavaScript. */
export function Image({
  src,
  alt = '',
  width,
  height,
  objectFit,
  className = '',
  style,
  fallback,
  onLoad,
  onError,
  ...props
}: ImageProps) {
  const hydrated = useHydrated()
  const resolved = src ? imageSource(src, hydrated) : undefined
  return (
    <ImageContent
      key={resolved}
      {...props}
      src={resolved}
      alt={alt}
      width={width}
      height={height}
      objectFit={objectFit}
      className={className}
      style={style}
      fallback={fallback}
      onLoad={onLoad}
      onError={onError}
    />
  )
}
function ImageContent({
  src,
  alt = '',
  width,
  height,
  objectFit,
  className = '',
  style,
  fallback,
  onLoad,
  onError,
  ...props
}: ImageProps) {
  const image = useRef<HTMLImageElement>(null)
  const [state, setState] = useState(src ? 'loading' : 'error')
  return (
    <span
      className={`app-image ${className}`}
      style={{ width, height, objectFit, ...style }}
      data-state={state}
      aria-busy={state === 'loading'}
      role={!src && alt ? 'img' : undefined}
      aria-label={!src && alt ? alt : undefined}
    >
      {state !== 'loaded' && fallback && (
        <span className="app-image-fallback" aria-hidden="true">
          {fallback}
        </span>
      )}
      {src && (
        <img
          {...props}
          ref={(node) => {
            image.current = node
            if (node?.complete && node.naturalWidth) setState('loaded')
          }}
          src={src}
          alt={alt}
          style={{ objectFit: 'inherit' }}
          onLoad={(event) => {
            setState('loaded')
            onLoad?.(event)
          }}
          onError={(event) => {
            setState('error')
            onError?.(event)
          }}
        />
      )}
    </span>
  )
}
