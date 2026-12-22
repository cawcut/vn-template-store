import { translate as tr, useT } from '../../../../i18n/runtime'
import { Upload, Download } from 'lucide-react'
import { Icon } from '../../../../components/Icon'
import { BulkActions } from '../../../../components/BulkActions'
import type { ActionItem } from '../../../../components/ActionDropdown'

export function BulkContentActions({
  count,
  busy,
  collections,
  allSelected,
  onSelectAll,
  onChange,
  onDelete,
  onClear,
  moveActions = [],
}: {
  moveActions?: ActionItem[]
  count: number
  busy: boolean
  collections: boolean
  allSelected: boolean
  onSelectAll: () => void
  onChange: (changes: Record<string, boolean>) => void
  onDelete: () => void
  onClear: () => void
}) {
  const tr = useT()

  const actions: (ActionItem & { inline?: boolean })[] = [
    {
      key: 'publish',
      label: tr('admin.bulkContentActions.publish'),
      inline: true,
      icon: collections ? undefined : (
        <Icon icon={Upload} color="currentColor" />
      ),
      onAction: () => onChange({ visible: true }),
    },
    {
      key: 'unpublish',
      label: tr('admin.bulkContentActions.unpublish'),
      inline: true,
      icon: collections ? undefined : (
        <Icon icon={Download} color="currentColor" />
      ),
      onAction: () => onChange({ visible: false }),
    },
    ...(collections
      ? [
          {
            key: 'feature',
            label: tr('admin.bulkContentActions.markAsHot'),
            onAction: () => onChange({ featured: true }),
          },
          {
            key: 'unfeature',
            label: tr('admin.bulkContentActions.removeHot'),
            onAction: () => onChange({ featured: false }),
          },
        ]
      : []),
    ...moveActions,
    {
      key: 'delete',
      label: tr('common.actions.delete'),
      isDestructive: true,
      onAction: onDelete,
    },
  ]
  return (
    <BulkActions
      showSeparators={collections}
      count={count}
      busy={busy}
      allSelected={allSelected}
      onSelectAll={onSelectAll}
      onClear={onClear}
      actions={actions}
    />
  )
}
