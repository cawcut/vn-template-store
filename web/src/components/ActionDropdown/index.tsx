import { translate as tr, useT } from '../../i18n/runtime'
import { EllipsisVertical } from 'lucide-react'
import { Icon } from '../Icon'
import { useRef, type ReactNode } from 'react'
import {
  Button,
  Menu,
  MenuItem,
  MenuTrigger,
  Popover,
} from 'react-aria-components'
import './styles.css'

export type ActionItem = {
  key: string
  label: string
  icon?: ReactNode
  onAction: () => void
  separatorBefore?: boolean
  disabledReason?: string
  isDisabled?: boolean
  isDestructive?: boolean
}
export default function ActionDropdown({
  actions,
  ariaLabel = tr('common.feedback.actions'),
  isDisabled = false,
}: {
  actions: ActionItem[]
  ariaLabel?: string
  isDisabled?: boolean
}) {
  const trigger = useRef<HTMLButtonElement>(null)
  return (
    <MenuTrigger>
      <Button
        ref={trigger}
        className="admin-action-trigger"
        aria-label={ariaLabel}
        isDisabled={isDisabled}
      >
        <Icon icon={EllipsisVertical} />
      </Button>
      <Popover
        className="admin-action-popover"
        placement="bottom end"
        offset={4}
      >
        <Menu
          className="admin-action-menu"
          aria-label={ariaLabel}
          items={actions}
          onAction={(key) => {
            const action = actions.find((item) => item.key === key)
            // Let the menu's focus scope close before opening a nonmodal editor.
            requestAnimationFrame(() => {
              if (!trigger.current?.isConnected) return
              trigger.current.focus({ preventScroll: true })
              action?.onAction()
            })
          }}
        >
          {(action) => (
            <MenuItem
              id={action.key}
              textValue={action.label}
              isDisabled={action.isDisabled}
              className={`admin-action-item${action.isDestructive ? ' is-destructive' : ''}`}
            >
              {action.icon}
              {action.label}
            </MenuItem>
          )}
        </Menu>
      </Popover>
    </MenuTrigger>
  )
}
