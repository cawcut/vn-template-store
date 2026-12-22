import { translate as tr, useT } from '../../../../i18n/runtime'
import { BulkActions } from '../../../../components/BulkActions'

export type TemplateBulkAction =
  | 'publish'
  | 'unpublish'
  | 'delete'
  | 'tags'
  | 'category'
export function TemplateBulkActions({
  onAction,
  ...props
}: {
  count: number
  allSelected: boolean
  busy: boolean
  onSelectAll: () => void
  onClear: () => void
  onAction: (action: TemplateBulkAction) => void
}) {
  const tr = useT()

  return (
    <BulkActions
      {...props}
      showSeparators
      ariaLabel={tr('admin.templateBulkActions.selectedTemplateActions')}
      actions={[
        ...[
          {
            key: 'publish',
            label: tr('admin.templateBulkActions.publish'),
            inline: true,
          },
          {
            key: 'unpublish',
            label: tr('admin.templateBulkActions.unpublish'),
            inline: true,
          },
          { key: 'tags', label: tr('common.fields.tags') },
          { key: 'category', label: tr('common.fields.category') },
          {
            key: 'delete',
            label: tr('common.actions.delete'),
            isDestructive: true,
          },
        ].map((action) => ({
          ...action,
          onAction: () => onAction(action.key as TemplateBulkAction),
        })),
      ]}
    />
  )
}
