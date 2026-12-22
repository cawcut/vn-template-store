import type { Ref } from 'react'
import { LoadingDots } from '../LoadingDots'
import {
  Button as AriaButton,
  type ButtonProps as AriaButtonProps,
} from 'react-aria-components'
import './styles.css'

export type ButtonProps = AriaButtonProps & {
  ref?: Ref<HTMLButtonElement>
  variant?: 'primary' | 'secondary' | 'tertiary'
  tone?: 'emphasis' | 'neutral' | 'positive' | 'destructive'
  size?: 'small' | 'medium' | 'large'
}
export function Button({
  variant = 'primary',
  tone = 'emphasis',
  size = 'medium',
  className,
  children,
  isPending = false,
  ...props
}: ButtonProps) {
  return (
    <AriaButton
      {...props}
      isPending={isPending}
      aria-busy={isPending || undefined}
      data-variant={variant}
      data-tone={tone}
      data-size={size}
      className={(state) =>
        `ui-button ${typeof className === 'function' ? className(state) : (className ?? '')}`
      }
    >
      {(state) => (
        <>
          <span className="ui-button-content">
            {typeof children === 'function' ? children(state) : children}
          </span>
          {isPending && (
            <LoadingDots className="ui-button-pending" decorative />
          )}
        </>
      )}
    </AriaButton>
  )
}
