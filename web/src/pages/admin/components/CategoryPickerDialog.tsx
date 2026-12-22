import './category-picker.css'
import { CategoryIcon } from './CategoryIcon'
import { Check } from 'lucide-react'
import { Icon } from '../../../components/Icon'
import { SharedOverflowText } from '../../../components/SharedOverflowText'
import { useState } from 'react'
import { ListBox, ListBoxItem } from 'react-aria-components'
import { AdminModal } from './AdminModal'
import { Button } from '../../../components/Button'
import { SearchInput } from '../../../components/SearchInput'
import { useT } from '../../../i18n/runtime'
import type { Category } from '../api/client'

export function CategoryPickerDialog({
  items,
  busy,
  onClose,
  onPick,
  title,
  submitLabel,
  initialTarget,
  isLoading = false,
  feedback,
  footerStart,
  searchLabel,
  listLabel,
  itemIcon,
}: {
  items: Pick<Category, 'id' | 'name' | 'icon'>[]
  busy: boolean
  onClose: () => void
  onPick: (id: number) => void
  title: string
  submitLabel: string
  initialTarget?: number
  isLoading?: boolean
  feedback?: import('react').ReactNode
  searchLabel?: string
  listLabel?: string
  itemIcon?: () => import('react').ReactNode
  footerStart?: import('react').ReactNode
}) {
  const tr = useT()
  const [search, setSearch] = useState('')
  const [target, setTarget] = useState<number | undefined>(initialTarget)
  const filtered = items.filter((item) =>
    item.name.toLowerCase().includes(search.trim().toLowerCase())
  )
  return (
    <AdminModal
      className={`category-move-modal${filtered.length ? '' : ' category-move-empty'}`}
      title={title}
      isLoading={isLoading}
      busy={busy}
      onClose={onClose}
      onSubmit={(event) => {
        event.preventDefault()
        if (
          target !== undefined &&
          filtered.some((item) => item.id === target) &&
          !busy
        )
          onPick(target)
      }}
      footer={
        <>
          {footerStart && (
            <div className="category-picker-footer-start">{footerStart}</div>
          )}
          <Button
            variant="tertiary"
            tone="neutral"
            isDisabled={busy}
            onPress={onClose}
          >
            {tr('common.actions.cancel')}
          </Button>
          <Button
            type="submit"
            tone="emphasis"
            isPending={busy}
            isDisabled={!filtered.some((item) => item.id === target)}
          >
            {submitLabel}
          </Button>
        </>
      }
    >
      {feedback}
      <div className="category-move-picker">
        <SearchInput
          ariaLabel={searchLabel ?? tr('admin.categoriesPage.searchCategories')}
          isDisabled={busy}
          value={search}
          onChange={setSearch}
          onClear={() => setSearch('')}
        />
        <ListBox
          className="category-move-targets"
          aria-label={
            listLabel ?? tr('admin.categoryBulkActions.targetCategory')
          }
          selectionMode="single"
          selectionBehavior="replace"
          disallowEmptySelection
          selectedKeys={target === undefined ? [] : [target]}
          disabledKeys={busy ? items.map((item) => item.id) : []}
          onSelectionChange={(keys) => {
            if (keys !== 'all') {
              const key = [...keys][0]
              setTarget(key === undefined ? undefined : Number(key))
            }
          }}
          renderEmptyState={() => (
            <span role="status">{tr('common.empty.noResults')}</span>
          )}
        >
          {filtered.map((item) => (
            <ListBoxItem
              className="category-move-target"
              id={item.id}
              key={item.id}
              textValue={item.name}
            >
              {({ isSelected }) => (
                <>
                  <span className="category-move-icon" aria-hidden="true">
                    {itemIcon ? itemIcon() : <CategoryIcon icon={item.icon} />}
                  </span>
                  <SharedOverflowText
                    className="category-move-name"
                    text={item.name}
                    tabIndex={-1}
                    onClick={() => {
                      if (!busy) setTarget(item.id)
                    }}
                  />
                  {isSelected && (
                    <Icon icon={Check} size={16} color="currentColor" />
                  )}
                </>
              )}
            </ListBoxItem>
          ))}
        </ListBox>
      </div>
    </AdminModal>
  )
}
