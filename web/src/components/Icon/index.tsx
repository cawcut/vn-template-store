import type { LucideIcon, LucideProps } from 'lucide-react'

export function Icon({
  icon: Glyph,
  size = 'var(--icon-size, 20px)',
  color,
  style,
  ...props
}: LucideProps & { icon: LucideIcon }) {
  return (
    <Glyph
      aria-hidden="true"
      size={size}
      strokeWidth={1.5}
      {...props}
      style={{
        width: size,
        height: size,
        flexShrink: 0,
        fill: 'none',
        stroke: 'currentColor',
        strokeWidth: 1.5,
        color: color ?? 'var(--icon-color, var(--font-color-secondary))',
        ...style,
      }}
    />
  )
}
