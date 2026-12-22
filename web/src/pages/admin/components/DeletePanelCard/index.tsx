import { translate as tr, useT } from '../../../../i18n/runtime'
import { useRef, useState } from 'react'
import {
  Dialog,
  DialogTrigger,
  Heading,
  OverlayArrow,
  Popover,
} from 'react-aria-components'
import { Button } from '../../../../components/Button'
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

  const [open, setOpen] = useState(false)
  const [pending, setPending] = useState(false)
  const locked = useRef(false)
  async function confirm() {
    if (locked.current) return
    locked.current = true
    setPending(true)
    onPendingChange(true)
    try {
      await onDelete()
    } catch {
      // The shared API layer displays the error toast. Keep confirmation open.
      locked.current = false
      setPending(false)
      onPendingChange(false)
      return
    }
    setOpen(false)
    try {
      await onDeleted()
    } catch {
      /* Refresh errors are reported by the API layer. */
    }
  }
  return (
    <section
      className="category-panel-section admin-delete-panel-card"
      aria-label={tr('common.confirm.deleteKind', { kind: kind })}
    >
      <DialogTrigger
        isOpen={open}
        onOpenChange={(value) => {
          if (!locked.current) setOpen(value)
        }}
      >
        <ButtonInline tone="destructive" isDisabled={isDisabled || pending}>
          {tr('common.actions.delete')}{' '}
        </ButtonInline>
        <Popover
          className="admin-delete-inline"
          placement="bottom start"
          offset={8}
          isKeyboardDismissDisabled={pending}
        >
          <OverlayArrow>
            <svg width="16" height="8" viewBox="0 0 16 8">
              <path d="M0 8 8 0l8 8Z" />
            </svg>
          </OverlayArrow>
          <Dialog className="admin-delete-dialog">
            <header>
              <Heading slot="title">
                {tr('common.confirm.delete', {
                  slice1: kind.charAt(0).toUpperCase() + kind.slice(1),
                })}
              </Heading>
              <Button
                variant="tertiary"
                tone="neutral"
                size="small"
                aria-label={tr('common.confirm.closeConfirmation')}
                isDisabled={pending}
                onPress={() => setOpen(false)}
              >
                ×
              </Button>
            </header>
            <p>
              {tr(
                'common.confirm.areYouSureYouWantToDeleteThisThisActionCannotBe',
                {
                  kind: kind,
                  templatesWillNotBeDeleted:
                    kind === 'category'
                      ? tr('common.files.itsTemplatesWillBecomeUncategorized')
                      : kind === 'collection'
                        ? tr('common.confirm.templatesWillNotBeDeleted')
                        : '',
                }
              )}
            </p>
            <footer>
              <Button
                variant="tertiary"
                tone="neutral"
                isDisabled={pending}
                onPress={() => setOpen(false)}
              >
                {tr('common.actions.cancel')}
              </Button>
              <Button
                tone="destructive"
                isPending={pending}
                isDisabled={pending}
                onPress={() => {
                  void confirm()
                }}
              >
                {tr('common.actions.delete')}
              </Button>
            </footer>
          </Dialog>
        </Popover>
      </DialogTrigger>
    </section>
  )
}
