import { useT } from '../../../../i18n/runtime'
import type { Category } from '../../api/client'
import { CategoryPickerDialog } from '../../components/CategoryPickerDialog'

export function CategoryMoveDialog({
  items,
  busy,
  onClose,
  onMove,
}: {
  items: Category[]
  busy: boolean
  onClose: () => void
  onMove: (id: number) => void
}) {
  const tr = useT()
  return (
    <CategoryPickerDialog
      items={items}
      busy={busy}
      onClose={onClose}
      onPick={onMove}
      title={tr('admin.categoryBulkActions.moveDialogTitle')}
      submitLabel={tr('admin.categoryBulkActions.move')}
    />
  )
}
