import { useRef, useState } from 'react'
import {
  Menu,
  MenuItem,
  MenuTrigger,
  Popover,
  Separator,
} from 'react-aria-components'
import { ChevronDown } from 'lucide-react'
import { Button } from '../../../../components/Button'
import { useT } from '../../../../i18n/runtime'

export function CategoryMoveMenu({
  busy,
  onMove,
  onPosition,
}: {
  busy: boolean
  onMove: (target: 'top' | 'bottom') => void
  onPosition: () => void
}) {
  const tr = useT()
  const trigger = useRef<HTMLButtonElement>(null)
  const [offset, setOffset] = useState(4)

  return (
    <MenuTrigger
      onOpenChange={(open) => {
        if (!open || !trigger.current) return
        const button = trigger.current.getBoundingClientRect()
        const toolbar = trigger.current
          .closest('.template-bulk-actions')
          ?.getBoundingClientRect()
        setOffset(4 + (toolbar ? button.top - toolbar.top : 0))
      }}
    >
      <Button ref={trigger} variant="tertiary" tone="neutral" isDisabled={busy}>
        {tr('admin.categoryBulkActions.move')} <ChevronDown size={12} />
      </Button>
      <Popover
        placement="top start"
        offset={offset}
        className="admin-action-popover template-bulk-menu"
      >
        <Menu
          className="admin-action-menu"
          aria-label={tr('admin.categoryBulkActions.move')}
          onAction={(key) => {
            if (key === 'position') requestAnimationFrame(onPosition)
            else onMove(key as 'top' | 'bottom')
          }}
        >
          <MenuItem id="top" className="admin-action-item">
            {tr('admin.categoryBulkActions.moveToTop')}
          </MenuItem>
          <MenuItem id="bottom" className="admin-action-item">
            {tr('admin.categoryBulkActions.moveToBottom')}
          </MenuItem>
          <Separator className="category-move-separator" />
          <MenuItem id="position" className="admin-action-item">
            {tr('admin.categoryBulkActions.moveToPosition')}
          </MenuItem>
        </Menu>
      </Popover>
    </MenuTrigger>
  )
}
