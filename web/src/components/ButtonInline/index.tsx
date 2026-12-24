import { LoadingDots } from '../LoadingDots'
import {
  Button as AriaButton,
  Link as AriaLink,
  type ButtonProps,
  type LinkProps,
} from 'react-aria-components'
import './styles.css'

type InlineTone = { tone?: 'emphasis' | 'neutral' | 'destructive' }

export function ButtonInline(
  props:
    | (ButtonProps & InlineTone)
    | (LinkProps & InlineTone & { href: string })
) {
  if ('href' in props) {
    const { tone = 'emphasis', className, ...linkProps } = props
    return (
      <AriaLink
        {...linkProps}
        data-tone={tone}
        className={(state) =>
          `ui-button-inline ${typeof className === 'function' ? className(state) : (className ?? '')}`
        }
      />
    )
  }
  return <ButtonInlineButton {...props} />
}

function ButtonInlineButton({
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
