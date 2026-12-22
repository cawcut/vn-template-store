import { LoadingDots } from '../LoadingDots'
import { Button as AriaButton, type ButtonProps } from 'react-aria-components'
import './styles.css'

export function ButtonInline({
  tone = 'emphasis',
  className,
  children,
  isPending = false,
  ...props
}: ButtonProps & { tone?: 'emphasis' | 'neutral' | 'destructive' }) {
  return (
    <AriaButton
      {...props}
      isPending={isPending}
      aria-busy={isPending || undefined}
      data-tone={tone}
      className={(state) =>
        `ui-button-inline ${typeof className === 'function' ? className(state) : (className ?? '')}`
      }
    >
      {(state) => (
        <>
          <span className="ui-button-inline-content">
            {typeof children === 'function' ? children(state) : children}
          </span>
          {isPending && (
            <LoadingDots className="ui-button-inline-pending" decorative />
          )}
        </>
      )}
    </AriaButton>
  )
}
