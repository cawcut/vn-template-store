import { useT } from '../../../../i18n/runtime'
import { useRef, useState } from 'react'
import { Confirm } from '../../../../components/Confirm'
import { ButtonInline } from '../../../../components/ButtonInline'
import './styles.css'

export function DeletePanelCard({
  kind,
  isDisabled,
  onDelete,
  onDeleted,
  onPendingChange,
}: {
  kind: 'category' | 'template' | 'collection' | 'banner'
  isDisabled: boolean
  onDelete: () => Promise<unknown>
  onDeleted: () => Promise<void>
  onPendingChange: (pending: boolean) => void
}) {
  const tr = useT()
  const [pending, setPending] = useState(false)
  const locked = useRef(false)
  async function confirmDelete() {
    if (locked.current || isDisabled) return
    locked.current = true
    try {
      const deleted = await Confirm({
        title: tr('common.confirm.delete', {
          slice1: kind.charAt(0).toUpperCase() + kind.slice(1),
        }),
        body: tr(
          'common.confirm.areYouSureYouWantToDeleteThisThisActionCannotBe',
          {
            kind,
            templatesWillNotBeDeleted:
              kind === 'category'
                ? tr('common.files.itsTemplatesWillBecomeUncategorized')
                : kind === 'collection'
                  ? tr('common.confirm.templatesWillNotBeDeleted')
                  : '',
          }
        ),
        tone: 'destructive',
        confirmText: tr('common.actions.delete'),
        onConfirm: async () => {
          setPending(true)
          onPendingChange(true)
          try {
            await onDelete()
          } catch (error) {
            setPending(false)
            onPendingChange(false)
            throw error
          }
        },
      })
      if (deleted) {
        try {
          await onDeleted()
        } catch {
          /* The shared API layer reports refresh failures. */
        }
      }
    } finally {
      locked.current = false
      setPending(false)
      onPendingChange(false)
    }
  }
  return (
    <section
      className="category-panel-section admin-delete-panel-card"
      aria-label={tr('common.confirm.deleteKind', { kind })}
    >
      <ButtonInline
        tone="destructive"
        isDisabled={isDisabled || pending}
        onPress={() => void confirmDelete()}
      >
        {tr('common.actions.delete')}
      </ButtonInline>
    </section>
  )
}
