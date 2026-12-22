import { runAdminBatches } from '../../api/batch'
import { translate as tr, useT } from '../../../../i18n/runtime'
import { ErrorToast } from '../../../../components/Toast/ErrorToast'
import { useRef, useState } from 'react'
import { AdminModal } from '../../components/AdminModal'
import { Button } from '../../../../components/Button'
import { InputTag } from '../../../../components/InputTag'
import { normalizeTag } from '../../../../components/TagSuggestions'
import { TemplateCategoryDialog } from './TemplateCategoryDialog'
import { adminApi, json, type Template } from '../../api/client'

export function TemplateBulkEditDialog({
  field,
  items,
  onClose,
  onSaved,
}: {
  field: 'tags' | 'category'
  items: Template[]
  onClose: () => void
  onSaved: (failedIds: number[]) => Promise<void>
}) {
  const tr = useT()

  const [tags, setTags] = useState<string[]>(() => {
    const union = new Map<string, string>()
    for (const item of items)
      for (const tag of item.tags) {
        const normalized = normalizeTag(tag)
        if (normalized !== '#' && !union.has(normalized.toLocaleLowerCase()))
          union.set(normalized.toLocaleLowerCase(), normalized)
      }
    return [...union.values()]
  })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const lock = useRef(false)
  const remaining = useRef(items)
  async function save(categoryId?: number) {
    if (lock.current) return
    const changes =
      field === 'category'
        ? { category_id: categoryId === 0 ? null : categoryId }
        : { tags }
    if (field === 'tags' && tags.length > 30) {
      setError(tr('admin.templateBulkEditDialog.tooManyTags'))
      return
    }
    lock.current = true
    setBusy(true)
    setError('')
    try {
      const failedIds = new Set(
        await runAdminBatches(
          remaining.current.map((item) => item.id),
          50,
          (ids) => adminApi('/templates', json('PATCH', { ids, ...changes }))
        )
      )
      const failed = remaining.current.filter((item) => failedIds.has(item.id))
      remaining.current = failed
      if (failed.length) {
        setError(
          tr('admin.templateBulkEditDialog.partialFailure', {
            count: failed.length,
          })
        )
        return
      }
      await onSaved([])
      onClose()
    } finally {
      lock.current = false
      setBusy(false)
    }
  }
  function close() {
    if (remaining.current.length !== items.length)
      void onSaved(remaining.current.map((item) => item.id))
    onClose()
  }
  if (field === 'category')
    return (
      <TemplateCategoryDialog
        busy={busy}
        error={error}
        initialTarget={
          items.every((item) => item.category_id === items[0]?.category_id)
            ? (items[0]?.category_id ?? 0)
            : undefined
        }
        onClose={close}
        onSave={(id) => {
          void save(id)
        }}
      />
    )
  return (
    <AdminModal
      title={tr('admin.templateBulkEditDialog.changeTags')}
      busy={busy}
      onClose={close}
      onSubmit={(event) => {
        event.preventDefault()
        void save()
      }}
      footer={
        <>
          <Button tone="neutral" isDisabled={busy} onPress={close}>
            {tr('common.actions.cancel')}
          </Button>
          <Button
            type="submit"
            isDisabled={busy || tags.length > 30}
            isPending={busy}
          >
            {tr('common.actions.save')}
          </Button>
        </>
      }
    >
      <span>
        {tr('admin.templateBulkEditDialog.updateSelectedOther', {
          count: items.length,
        })}
      </span>
      <InputTag
        value={tags}
        onChange={(next) => {
          setTags(next)
          setError('')
        }}
        isDisabled={busy}
        expanded
      />
      {tags.length > 30 && (
        <span className="admin-input-tag-error" role="alert">
          {tr('admin.templateBulkEditDialog.tooManyTags')}
        </span>
      )}
      {error && <ErrorToast error={error} />}
    </AdminModal>
  )
}
