import { isValidElement, type CSSProperties, type HTMLAttributes } from 'react'
import './styles.css'

type SkeletonSize = {
  width?: CSSProperties['width']
  height?: CSSProperties['height']
}

type SkeletonProps = HTMLAttributes<HTMLDivElement> &
  SkeletonSize & {
    motif?: 'light' | 'dark'
  }

export type SkeletonLoaderProps = SkeletonProps & { isLoading?: boolean }
export type SkeletonBlockProps = SkeletonProps & { rounded?: boolean }

export function SkeletonLoader({
  children,
  isLoading = true,
  width,
  height,
  motif,
  className = '',
  style,
  ...props
}: SkeletonLoaderProps) {
  if (!isLoading && isValidElement(children)) return children
  return (
    <div
      {...props}
      className={`ui-skeleton-loader ${className}`}
      data-motif={motif}
      style={{ width, height, ...style }}
    >
      <div className="ui-skeleton-gradient" aria-hidden="true" />
      {children}
    </div>
  )
}

export function SkeletonBlock({
  width,
  height,
  rounded = true,
  motif,
  className = '',
  style,
  ...props
}: SkeletonBlockProps) {
  return (
    <div
      {...props}
      className={`ui-skeleton-block ${className}`}
      data-rounded={rounded || undefined}
      data-motif={motif}
      style={{ width, height, ...style }}
    />
  )
}

export const Skeleton = { Block: SkeletonBlock }
export default Skeleton
