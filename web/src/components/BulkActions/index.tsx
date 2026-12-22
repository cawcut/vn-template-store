import { SharedOverflowText } from '../SharedOverflowText'
import { Fragment, useState, type ReactNode } from 'react'
import { translate as tr, useT } from '../../i18n/runtime'
import { Tooltip } from '../Tooltip'
import { Button as ActionButton, type ButtonProps } from '../Button'
import { ButtonInline } from '../ButtonInline'
import {
  Button,
  Menu,
  MenuItem,
  MenuTrigger,
  Popover,
  TooltipTrigger,
  Separator,
} from 'react-aria-components'
import { ChevronsUpDown, X } from 'lucide-react'
import './styles.css'

import type { ActionItem } from '../ActionDropdown'

function DisabledActionLabel({
  label,
  reason,
}: {
  label: string
  reason: string
}) {
  const [offset, setOffset] = useState(32)
  const updateOffset = (element: HTMLElement) => {
    const menu = element.closest('.template-bulk-menu')?.getBoundingClientRect()
    if (!menu) return
    const text = element.getBoundingClientRect()
    // Include the menu's padding on either side, including when the tooltip flips.
    setOffset(16 + Math.max(text.left - menu.left, menu.right - text.right))
  }
  return (
    <SharedOverflowText
      text={label}
      style={{ width: '100%' }}
      description={reason}
      tooltipProps={{ placement: 'left', offset }}
      forceOverflow
      tabIndex={-1}
      onPointerEnter={(event) => updateOffset(event.currentTarget)}
      onFocusCapture={(event) => updateOffset(event.currentTarget)}
    />
  )
}

export function BulkActions({
  count,
  allSelected,
  busy,
  onSelectAll,
  onClear,
  actions,
  showSeparators = false,
  ariaLabel = tr('common.feedback.selectedItemActions'),
}: {
  showSeparators?: boolean
  count: number
  allSelected: boolean
  busy: boolean
  onSelectAll: () => void
  onClear: () => void
  actions: Array<
    ActionItem & {
      tone?: ButtonProps['tone']
      inline?: boolean
      variant?: ButtonProps['variant']
      content?: ReactNode
    }
  >
  ariaLabel?: string
}) {
  const tr = useT()
  const [pendingKey, setPendingKey] = useState<string>()

  const orderedActions = [
    ...actions.filter((action) => !action.isDestructive),
    ...actions.filter((action) => action.isDestructive),
  ]
  const inlineActions = orderedActions.filter(
    (action) => orderedActions.length <= 3 || action.inline
  )
  const menuActions = orderedActions.filter(
    (action) => !inlineActions.includes(action)
  )
  if (!count) return null
  return (
    <div
      className="template-bulk-actions"
      role="group"
      aria-label={ariaLabel}
      aria-busy={busy}
      data-inline-actions={menuActions.length === 0 || undefined}
    >
      <span aria-live="polite">
        {tr('common.counts.selected', { count: count })}
      </span>
      <ButtonInline
        tone="emphasis"
        isDisabled={busy}
        onPress={allSelected ? onClear : onSelectAll}
      >
        {allSelected
          ? tr('common.actions.deselectAll')
          : tr('common.actions.selectAll')}
      </ButtonInline>
      {showSeparators && (
        <span className="template-bulk-divider" aria-hidden="true" />
      )}
      {inlineActions.map((action) =>
        action.content ? (
          <Fragment key={action.key}>{action.content}</Fragment>
        ) : action.icon ? (
          <TooltipTrigger key={action.key} delay={300} closeDelay={0}>
            <ActionButton
              className="template-bulk-icon"
              aria-label={action.label}
              tone={
                action.isDestructive
                  ? 'destructive'
                  : (action.tone ?? 'neutral')
              }
              variant="tertiary"
              isPending={busy && pendingKey === action.key}
              isDisabled={busy || action.isDisabled}
              onPress={() => {
                setPendingKey(action.key)
                action.onAction()
              }}
            >
              {action.icon}
            </ActionButton>
            <Tooltip placement="top" offset={20}>
              {action.label}
            </Tooltip>
          </TooltipTrigger>
        ) : (
          <ActionButton
            key={action.key}
            tone={
              action.isDestructive ? 'destructive' : (action.tone ?? 'neutral')
            }
            variant={
              action.variant ??
              (action.tone === 'emphasis' || action.isDestructive
                ? 'primary'
                : 'tertiary')
            }
            isPending={busy && pendingKey === action.key}
            isDisabled={busy || action.isDisabled}
            onPress={() => {
              setPendingKey(action.key)
              action.onAction()
            }}
          >
            {action.icon}
            {action.label}
          </ActionButton>
        )
      )}
      {menuActions.length > 0 && (
        <MenuTrigger>
          <ActionButton
            className="template-bulk-more"
            variant="tertiary"
            tone="neutral"
            isDisabled={busy}
            isPending={
              busy && menuActions.some((action) => action.key === pendingKey)
            }
          >
            {tr('common.actions.moreActions')} <ChevronsUpDown size={16} />
          </ActionButton>
          <Popover
            placement="top end"
            offset={20}
            className="admin-action-popover template-bulk-menu"
          >
            <Menu
              aria-label={tr('common.feedback.bulkActions')}
              className="admin-action-menu"
              onAction={(key) => {
                setPendingKey(String(key))
                actions.find((action) => action.key === key)?.onAction()
              }}
            >
              {menuActions.map((action, index) => (
                <Fragment key={action.key}>
                  {showSeparators &&
                    (action.isDestructive || action.separatorBefore) &&
                    index > 0 && (
                      <Separator className="template-bulk-menu-divider" />
                    )}
                  <MenuItem
                    key={action.key}
                    id={action.key}
                    isDisabled={action.isDisabled}
                    textValue={action.label}
                    aria-description={action.disabledReason}
                    className={`admin-action-item${action.isDestructive ? ' is-destructive' : ''}`}
                  >
                    {action.disabledReason ? (
                      <DisabledActionLabel
                        label={action.label}
                        reason={action.disabledReason}
                      />
                    ) : (
                      action.label
                    )}
                  </MenuItem>
                </Fragment>
              ))}
            </Menu>
          </Popover>
        </MenuTrigger>
      )}
      <Button
        className="template-bulk-close"
        aria-label={tr('common.actions.clearSelection')}
        isDisabled={busy}
        onPress={onClear}
      >
        <X size={20} />
      </Button>
    </div>
  )
}
