import {
  OverlayArrow,
  Tooltip as AriaTooltip,
  type TooltipProps,
} from 'react-aria-components'
import './styles.css'

export function Tooltip({
  children,
  className,
  showArrow = true,
  offset = 16,
  placement = 'top',
  shouldFlip = true,
  containerPadding = 8,
  arrowBoundaryOffset = 4,
  ...props
}: TooltipProps & { showArrow?: boolean; id?: string }) {
  return (
    <AriaTooltip
      {...props}
      offset={offset}
      placement={placement}
      shouldFlip={shouldFlip}
      containerPadding={containerPadding}
      arrowBoundaryOffset={arrowBoundaryOffset}
      className={(state) =>
        `shared-tooltip ${typeof className === 'function' ? className(state) : (className ?? '')}`
      }
    >
      {(state) => (
        <>
          {showArrow && (
            <OverlayArrow className="shared-tooltip-arrow">
              <svg width="16" height="8" viewBox="0 0 16 8" aria-hidden="true">
                <path d="M16 0H0L5.73726 6.87661C6.98694 8.37446 9.01306 8.37446 10.2627 6.87661L16 0Z" />
              </svg>
            </OverlayArrow>
          )}
          {typeof children === 'function' ? children(state) : children}
        </>
      )}
    </AriaTooltip>
  )
}
