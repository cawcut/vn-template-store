import { translate as tr, useT } from '../../../../i18n/runtime'
import { Image } from '../../../../components/Image'
import { Check } from 'lucide-react'
import { Icon } from '../../../../components/Icon'
import { ButtonInline } from '../../../../components/ButtonInline'
import { Button as AdminButton } from '../../../../components/Button'
import { useState } from 'react'
import { Checkbox, Dialog, DialogTrigger, Popover } from 'react-aria-components'
import { SearchInput } from '../../../../components/SearchInput'
import { Chips } from '../../../../components/Chips'
import { AdminIcon } from '../../components/AdminIcon'
import type { Template } from '../../api/client'

export function TemplatePickerPopover({
  templates,
  selected,
  onChange,
  isDisabled,
}: {
  templates: Template[]
  selected: Set<number>
  onChange: (value: Set<number>) => void
  isDisabled: boolean
}) {
  const tr = useT()

  const [open, setOpen] = useState(false)
  const [draft, setDraft] = useState(new Set<number>())
  const [search, setSearch] = useState('')
  // Snapshot on open so checking an option does not move it under the pointer.
  const [selectedOnOpen, setSelectedOnOpen] = useState(new Set<number>())
  const matching = templates.filter((item) =>
    item.title.toLocaleLowerCase().includes(search.trim().toLocaleLowerCase())
  )
  const filtered = [
    ...matching.filter((item) => selectedOnOpen.has(item.id)),
    ...matching.filter((item) => !selectedOnOpen.has(item.id)),
  ]
  const selectedTemplates = templates.filter((item) => selected.has(item.id))
  return (
    <div className="category-template-picker">
      {selectedTemplates.length > 0 && (
        <Chips
          ariaLabel={tr('admin.templatePickerPopover.selectedTemplates')}
          isDisabled={isDisabled}
          items={selectedTemplates.map((item) => ({
            id: item.id,
            label:
              item.title || tr('admin.templatePickerPopover.untitledTemplate'),
            image: item.cover_url,
          }))}
          onRemove={(ids) => {
            const next = new Set(selected)
            for (const id of ids) next.delete(id)
            onChange(next)
          }}
        />
      )}
      <DialogTrigger
        isOpen={open}
        onOpenChange={(value) => {
          if (value) {
            setDraft(new Set(selected))
            setSelectedOnOpen(new Set(selected))
            setSearch('')
          }
          setOpen(value)
        }}
      >
        <ButtonInline
          isDisabled={isDisabled}
          aria-label={tr('admin.templatePickerPopover.selectTemplates')}
        >
          {tr('admin.templatePickerPopover.select')}{' '}
        </ButtonInline>
        <Popover
          className="category-template-popover"
          placement="bottom start"
          offset={4}
        >
          <Dialog
            aria-label={tr('admin.templatePickerPopover.selectTemplates')}
            className="category-template-dialog"
          >
            <SearchInput
              value={search}
              onChange={setSearch}
              placeholder={tr('common.actions.search')}
              ariaLabel={tr('admin.templatePickerPopover.searchTemplates')}
              className="category-template-search"
            />
            <div
              className="category-template-list"
              aria-label={tr('admin.templatePickerPopover.templates')}
            >
              {filtered.length ? (
                filtered.map((item) => (
                  <Checkbox
                    key={item.id}
                    className="category-template-option"
                    isSelected={draft.has(item.id)}
                    onChange={(checked) =>
                      setDraft((previous) => {
                        const next = new Set(previous)
                        if (checked) next.add(item.id)
                        else next.delete(item.id)
                        return next
                      })
                    }
                  >
                    <span
                      className="category-template-check"
                      aria-hidden="true"
                    >
                      <Icon icon={Check} size={14} color="currentColor" />
                    </span>
                    <Image
                      src={item.cover_url ?? undefined}
                      alt=""
                      fallback={<AdminIcon name="templates" />}
                    />
                    <span
                      className="category-template-title"
                      title={item.title}
                    >
                      {item.title ||
                        tr('admin.templatePickerPopover.untitledTemplate')}
                    </span>
                  </Checkbox>
                ))
              ) : (
                <span className="category-picker-empty">
                  {search
                    ? tr('common.empty.noResults')
                    : tr('admin.templatePickerPopover.noTemplatesYet')}
                </span>
              )}
            </div>
            <footer className="category-picker-footer">
              <AdminButton tone="neutral" onPress={() => setOpen(false)}>
                {tr('common.actions.cancel')}{' '}
              </AdminButton>
              <AdminButton
                onPress={() => {
                  onChange(new Set(draft))
                  setOpen(false)
                }}
              >
                {tr('common.actions.save')}{' '}
              </AdminButton>
            </footer>
          </Dialog>
        </Popover>
      </DialogTrigger>
    </div>
  )
}
