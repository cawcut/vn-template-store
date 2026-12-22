import { useSynchronizedDraft } from '../../hooks/useSynchronizedDraft'
import { LoadingSkeleton } from '../../../../components/LoadingSkeleton'
import { translate as tr, useT } from '../../../../i18n/runtime'
import { FieldLabel } from '../../../../components/FieldLabel'
import { ErrorToast } from '../../../../components/Toast/ErrorToast'
import { inlineErrorMessage } from '../../../../api/networkError'
import { TextField } from '../../../../components/TextField'
import { InputError } from '../../../../components/InputError'
import { DeletePanelCard } from '../../components/DeletePanelCard'
import { Button as AdminButton } from '../../../../components/Button'
import { lazy, Suspense, useEffect, useState, type FormEvent } from 'react'
import { Input, Label, Switch } from 'react-aria-components'
import { AdminModal } from '../../components/AdminModal'
import { adminApi, json, type Category, type Template } from '../../api/client'
import { TemplatePickerPopover } from './TemplatePickerPopover'

const EmojiPicker = lazy(() =>
  import('../../../../components/EmojiPicker').then((module) => ({
    default: module.EmojiPicker,
  }))
)

export function CategoryPanel({
  category,
  onClose,
  onSaved,
}: {
  category?: Category
  onClose: () => void
  onSaved: () => Promise<void>
}) {
  const tr = useT()

  const [name, setName] = useState(category?.name ?? '')
  const [icon, setIcon] = useState(category?.icon ?? '')
  const [visible, setVisible] = useSynchronizedDraft(category?.visible ?? true)
  const [templates, setTemplates] = useState<Template[]>([])
  const [selected, setSelected] = useState<Set<number>>(new Set())
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  useEffect(() => {
    let cancelled = false
    setLoading(true)
    setError('')
    void (async () => {
      const all: Template[] = []
      let page = 1
      while (true) {
        const result = await adminApi<{ items: Template[]; total: number }>(
          `/templates?page=${page}&page_size=100`
        )
        all.push(...result.items)
        if (all.length >= result.total || result.items.length === 0) break
        page++
      }
      if (!cancelled) {
        setTemplates(all)
        setSelected(
          new Set(
            all
              .filter((item) => category && item.category_id === category.id)
              .map((item) => item.id)
          )
        )
        setLoading(false)
      }
    })().catch((cause) => {
      if (!cancelled) {
        setError(inlineErrorMessage(cause))
        setLoading(false)
      }
    })
    return () => {
      cancelled = true
    }
  }, [category])
  const originalTemplates = templates.filter(
    (item) => item.category_id === category?.id
  )
  const hasChanges = category
    ? name.trim() !== category.name ||
      icon.trim() !== category.icon ||
      visible !== category.visible ||
      selected.size !== originalTemplates.length ||
      originalTemplates.some((item) => !selected.has(item.id))
    : Boolean(name.trim() || icon.trim() || !visible || selected.size)
  async function submit(event: FormEvent) {
    event.preventDefault()
    if (busy || loading || !name.trim() || (category && !hasChanges)) return
    setBusy(true)
    setError('')
    try {
      await adminApi(
        category ? `/categories/${category.id}` : '/categories',
        json(category ? 'PATCH' : 'POST', {
          name: name.trim(),
          icon: icon.trim(),
          visible,
          template_ids: [...selected],
        })
      )
    } catch (cause) {
      setError(inlineErrorMessage(cause))
      setBusy(false)
      return
    }
    try {
      await onSaved()
    } finally {
      onClose()
    }
  }
  return (
    <AdminModal
      title={
        category
          ? tr('admin.categoryPanel.editCategory')
          : tr('admin.categoryPanel.addCategory')
      }
      size="side"
      isLoading={loading}
      busy={busy}
      onClose={onClose}
      onSubmit={submit}
      footer={
        !loading && hasChanges ? (
          <>
            <AdminButton
              type="submit"
              isDisabled={
                busy ||
                !!loading ||
                (!!category && !hasChanges) ||
                !name.trim() ||
                (!!error && templates.length === 0)
              }
              isPending={busy}
            >
              {category
                ? tr('common.actions.saveChanges')
                : tr('common.actions.add')}
            </AdminButton>
            <AdminButton tone="neutral" isDisabled={busy} onPress={onClose}>
              {tr('common.actions.cancel')}{' '}
            </AdminButton>
          </>
        ) : null
      }
    >
      <ErrorToast error={error} />
      <section
        className="category-panel-section"
        aria-labelledby="category-properties-title"
      >
        <h3 id="category-properties-title">
          {tr('admin.categoryPanel.properties')}
        </h3>
        <div className="category-property-group">
          <TextField
            className="admin-field category-property-row"
            isRequired
            validate={(value) =>
              !value.trim()
                ? tr('admin.categoryPanel.categoryNameIsRequired')
                : null
            }
            isDisabled={busy}
            value={name}
            onChange={setName}
          >
            <Label>{tr('common.fields.name')}</Label>
            <Input maxLength={32} autoFocus />
            <InputError
              label={tr('admin.categoryPanel.categoryName')}
              maxLength={32}
            />
          </TextField>
          <Suspense fallback={<LoadingSkeleton />}>
            <EmojiPicker
              label={tr('common.fields.icon')}
              value={icon}
              onChange={setIcon}
              isDisabled={busy}
            />
          </Suspense>
        </div>
        <div className="category-property-group">
          <Switch
            className="category-switch category-property-row"
            isSelected={visible}
            onChange={setVisible}
            isDisabled={busy}
          >
            <span>{tr('admin.categoryPanel.visibility')}</span>
            <span className="category-property-value">
              <span className="category-switch-track">
                <span />
              </span>
              {/* {visible ? 'Visible' : 'Hidden'} */}
            </span>
          </Switch>
        </div>
        <div className="category-property-group">
          <div className="category-property-row">
            <FieldLabel
              id="category-templates-label"
              isStatic
              description={tr(
                'admin.categoryPanel.templatesSelectedFromAnotherCategoryMoveHereWhenYouSaveChanges'
              )}
            >
              {tr('admin.categoryPanel.templates')}
            </FieldLabel>
            <div
              className="category-property-control"
              role="group"
              aria-labelledby="category-templates-label"
            >
              {loading ? (
                <LoadingSkeleton />
              ) : error && !templates.length ? null : (
                <TemplatePickerPopover
                  templates={templates}
                  selected={selected}
                  onChange={setSelected}
                  isDisabled={busy}
                />
              )}
            </div>
          </div>
        </div>
      </section>

      {category && (
        <DeletePanelCard
          kind="category"
          isDisabled={busy}
          onPendingChange={setBusy}
          onDelete={() =>
            adminApi(`/categories/${category.id}`, { method: 'DELETE' })
          }
          onDeleted={async () => {
            try {
              await onSaved()
            } finally {
              onClose()
            }
          }}
        />
      )}
    </AdminModal>
  )
}
