import { Link, composeRenderProps, type LinkProps } from 'react-aria-components'
import type { Ref } from 'react'
import './styles.css'

export interface ShowcaseButtonProps extends LinkProps {
  variant?: 'primary' | 'secondary'
  size?: 'sm' | 'md' | 'lg'
  fullWidth?: boolean
  ref?: Ref<HTMLAnchorElement>
}

/** Link-based actions retain React Aria routing, accessibility, and render props. */
export function ShowcaseButton({
  variant = 'primary',
  size = 'md',
  fullWidth = false,
  className,
  ...props
}: ShowcaseButtonProps) {
  return (
    <Link
      {...props}
      data-variant={variant}
      data-size={size}
      data-full-width={fullWidth || undefined}
      className={composeRenderProps(
        className,
        (value) => `showcase-link-button${value ? ` ${value}` : ''}`
      )}
    />
  )
}
