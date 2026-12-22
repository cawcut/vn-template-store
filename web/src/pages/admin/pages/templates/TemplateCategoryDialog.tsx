import { useEffect, useState } from 'react'
import { useT } from '../../../../i18n/runtime'
import { Button } from '../../../../components/Button'
import { ErrorToast } from '../../../../components/Toast/ErrorToast'
import { adminApi, type Category } from '../../api/client'
import { CategoryPickerDialog } from '../../components/CategoryPickerDialog'

export function TemplateCategoryDialog({
  busy,
  error,
  initialTarget,
  onClose,
  onSave,
}: {
  busy: boolean
  error: string
  initialTarget?: number
  onClose: () => void
  onSave: (id: number) => void
}) {
  const tr = useT()
  const [items, setItems] = useState<Category[]>([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [attempt, setAttempt] = useState(0)
  useEffect(() => {
    const controller = new AbortController()
    setLoading(true)
    setLoadError('')
    void adminApi<{ items: Category[] }>('/categories', {
      signal: controller.signal,
    })
      .then((result) => {
        if (!controller.signal.aborted) setItems(result.items)
      })
      .catch((cause) => {
        if (!controller.signal.aborted)
          setLoadError(cause instanceof Error ? cause.message : String(cause))
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false)
      })
    return () => controller.abort()
  }, [attempt])
  return (
    <CategoryPickerDialog
      items={loadError || loading ? [] : items}
      footerStart={
        <Button tone="neutral" isDisabled={busy} onPress={() => onSave(0)}>
          {tr('admin.templateBulkEditDialog.clearCategory')}
        </Button>
      }
      initialTarget={initialTarget}
      title={tr('admin.templateBulkEditDialog.changeCategory')}
      submitLabel={tr('common.actions.save')}
      busy={busy}
      isLoading={loading}
      onClose={onClose}
      onPick={onSave}
      feedback={
        <>
          <ErrorToast error={error || loadError} />
          {loadError && (
            <Button
              variant="tertiary"
              onPress={() => setAttempt((value) => value + 1)}
            >
              {tr('common.actions.retry')}
            </Button>
          )}
        </>
      }
    />
  )
}
