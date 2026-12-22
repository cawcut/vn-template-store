import {
  memo,
  useEffect,
  useId,
  useState,
  type ComponentProps,
  type CSSProperties,
  type HTMLAttributes,
  type ReactNode,
} from 'react'
import {
  TooltipTrigger,
  TooltipTriggerStateContext,
} from 'react-aria-components'
import { Tooltip } from '../Tooltip'
import { useTextOverflow } from './useTextOverflow'
import './styles.css'

export type SharedOverflowTextProps = Omit<
  HTMLAttributes<HTMLElement>,
  'children'
> & {
  text?: string | null
  children?: ReactNode
  description?: ReactNode
  as?: 'span' | 'strong'
  width?: CSSProperties['maxWidth']
  forceOverflow?: boolean
  isDisabled?: boolean
  onAction?: () => void
  tooltipProps?: Omit<
    ComponentProps<typeof Tooltip>,
    'children' | 'isOpen' | 'defaultOpen' | 'onOpenChange' | 'triggerRef' | 'id'
  >
}

/** Single-line ellipsis with the shared Tooltip only when the text is clipped. */
export const SharedOverflowText = memo(function SharedOverflowText({
  text,
  children,
  description,
  as: Tag = 'span',
  width,
  forceOverflow = false,
  isDisabled = false,
  tooltipProps,
  onAction,
  className = '',
  style,
  onPointerEnter,
  onFocusCapture,
  onClick,
  onPointerLeave,
  onBlur,
  onKeyDown,
  tabIndex,
  ...props
}: SharedOverflowTextProps) {
  const tooltipId = useId()
  const content = text ?? children
  const { element, overflow, measure } = useTextOverflow({
    content,
    className,
    style,
    width,
    tag: Tag,
    forceOverflow,
    isDisabled,
  })
  const [open, setOpen] = useState(false)
  useEffect(() => {
    if (isDisabled || (!forceOverflow && !overflow)) setOpen(false)
  }, [isDisabled, forceOverflow, overflow])
  const show = () =>
    !isDisabled && !!content && (forceOverflow || measure(true))
  useEffect(() => {
    if (!open) return
    const dismiss = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.stopPropagation()
        setOpen(false)
      }
    }
    const document = element.current?.ownerDocument
    document?.addEventListener('keydown', dismiss, true)
    return () => document?.removeEventListener('keydown', dismiss, true)
  }, [open])
  return (
    <TooltipTrigger
      delay={300}
      closeDelay={0}
      trigger="focus"
      isDisabled={isDisabled || !content}
      isOpen={open}
      onOpenChange={(next) => setOpen(next && show())}
    >
      <TooltipTriggerStateContext.Consumer>
        {(state) => (
          <Tag
            {...props}
            ref={element}
            role={props.role ?? (onAction ? 'button' : undefined)}
            className={`shared-overflow-text ${className}`}
            style={{ maxWidth: width, ...style }}
            tabIndex={
              tabIndex ?? (!isDisabled && (overflow || forceOverflow) ? 0 : -1)
            }
            aria-describedby={open ? tooltipId : props['aria-describedby']}
            data-overflow={overflow || forceOverflow || undefined}
            onPointerEnter={(event) => {
              if (event.pointerType !== 'touch' && show()) state?.open()
              onPointerEnter?.(event)
            }}
            onPointerLeave={(event) => {
              state?.close()
              onPointerLeave?.(event)
            }}
            onFocusCapture={(event) => {
              if (show() && event.currentTarget.matches(':focus-visible'))
                state?.open(true)
              onFocusCapture?.(event)
            }}
            onBlur={(event) => {
              state?.close(true)
              onBlur?.(event)
            }}
            onKeyDown={(event) => {
              if (
                onAction &&
                !isDisabled &&
                (event.key === 'Enter' || event.key === ' ')
              ) {
                event.preventDefault()
                event.stopPropagation()
                state?.close(true)
                onAction()
              }
              onKeyDown?.(event)
            }}
            onClick={(event) => {
              state?.close(true)
              if (onAction && !isDisabled) {
                event.stopPropagation()
                onAction()
              }
              onClick?.(event)
            }}
          >
            {content}
          </Tag>
        )}
      </TooltipTriggerStateContext.Consumer>
      {(overflow || forceOverflow || open) && (
        <Tooltip {...tooltipProps} id={tooltipId} triggerRef={element}>
          {description ?? content}
        </Tooltip>
      )}
    </TooltipTrigger>
  )
})

export default SharedOverflowText
