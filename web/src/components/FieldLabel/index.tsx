import { translate as tr, useT } from '../../i18n/runtime'
import { Tooltip } from '../Tooltip'
import { useState, type CSSProperties, type ReactNode } from 'react'
import { Info } from 'lucide-react'
import {
  Button,
  Label,
  TooltipTrigger,
  PreviewTrigger,
  Popover,
  Dialog,
  OverlayArrow,
} from 'react-aria-components'
import './styles.css'

/** Keep the interactive help button beside, rather than inside, the field label. */
export function FieldLabel({
  children,
  description,
  interactiveDescription = false,
  id,
  isStatic = false,
  isRequired = false,
  className,
  fontSize = 'var(--font-size-admin-side-form-label, var(--font-size-small))',
  color = 'var(--color-admin-side-form-label, var(--color-text-muted))',
  iconSize = 'var(--sizing-admin-field-info)',
  iconColor = 'var(--color-primary-blue)',
}: {
  children: string
  description?: ReactNode
  interactiveDescription?: boolean
  id?: string
  isStatic?: boolean
  isRequired?: boolean
  className?: string
  fontSize?: CSSProperties['fontSize']
  color?: CSSProperties['color']
  iconSize?: CSSProperties['width']
  iconColor?: CSSProperties['color']
}) {
  const tr = useT()

  const [open, setOpen] = useState(false)
  const labelStyle = { fontSize, color }
  return (
    <span className="admin-field-label">
      {isStatic ? (
        <span id={id} className={className} style={labelStyle}>
          {children}
          {isRequired && (
            <sup className="field-required" aria-hidden="true">
              *
            </sup>
          )}
        </span>
      ) : (
        <Label id={id} className={className} style={labelStyle}>
          {children}
          {isRequired && (
            <sup className="field-required" aria-hidden="true">
              *
            </sup>
          )}
        </Label>
      )}
      {description && interactiveDescription ? (
        <PreviewTrigger
          delay={300}
          closeDelay={200}
          isOpen={open}
          onOpenChange={setOpen}
        >
          <Button
            onHoverStart={() => setOpen(true)}
            onPress={() => setOpen(true)}
            className="admin-field-info"
            style={{ width: iconSize, height: iconSize, color: iconColor }}
            aria-label={tr('common.feedback.aboutChildren', { children })}
          >
            <Info aria-hidden="true" />
          </Button>
          <Popover className="shared-tooltip" placement="bottom" offset={8}>
            <OverlayArrow className="shared-tooltip-arrow">
              <svg width="16" height="8" viewBox="0 0 16 8" aria-hidden="true">
                <path d="M0 0L8 8L16 0Z" />
              </svg>
            </OverlayArrow>
            <Dialog aria-label={children}>{description}</Dialog>
          </Popover>
        </PreviewTrigger>
      ) : description ? (
        <TooltipTrigger
          delay={300}
          closeDelay={0}
          isOpen={open}
          onOpenChange={setOpen}
        >
          <Button
            slot={null}
            className="admin-field-info"
            style={{ width: iconSize, height: iconSize, color: iconColor }}
            aria-label={tr('common.feedback.aboutChildren', {
              children: children,
            })}
            onPress={() => setOpen((value) => !value)}
          >
            <Info aria-hidden="true" />
          </Button>
          <Tooltip placement="top" showArrow>
            {description}
          </Tooltip>
        </TooltipTrigger>
      ) : null}
    </span>
  )
}
