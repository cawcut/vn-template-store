import { SharedOverflowText } from '../SharedOverflowText'
import { LoadingDots } from '../LoadingDots'
import { translate as tr, useT } from '../../i18n/runtime'
import { ChevronDown } from 'lucide-react'
import { Icon } from '../Icon'
import { useApiSearch } from '../../hooks/useApiSearch'
import { useState } from 'react'
import {
  Button,
  Dialog,
  DialogTrigger,
  ListBox,
  ListBoxItem,
  Popover,
} from 'react-aria-components'
import { SearchInput } from '../SearchInput'
import type { SelectOption } from '../Select'
import './styles.css'

export function FilterSelect({
  label,
  value,
  onChange,
  options,
  searchable = false,
  isLoading = false,
}: {
  label: string
  value: string
  onChange: (value: string) => void
  options: SelectOption[]
  isLoading?: boolean
  searchable?: boolean
}) {
  const tr = useT()

  const [open, setOpen] = useState(false)
  const [search, setSearch] = useState('')
  const searchInput = useApiSearch(search, 'filter-select', setSearch)
  const active = value !== 'all'
  const selected = options.find((option) => option.id === value)
  const filtered = options.filter((option) =>
    option.label.toLowerCase().includes(search.trim().toLowerCase())
  )
  return (
    <DialogTrigger
      isOpen={open}
      onOpenChange={(next) => {
        setOpen(next)
        if (!next) searchInput.onClear()
      }}
    >
      <Button
        className="admin-filter-trigger"
        data-active={active || undefined}
        aria-label={tr('common.feedback.filterByToLowerCase', {
          toLowerCase: label.toLowerCase(),
        })}
      >
        {active && selected?.icon && (
          <span aria-hidden="true">{selected.icon}</span>
        )}
        <SharedOverflowText
          tabIndex={-1}
          text={active ? (selected?.label ?? label) : label}
        />
        <Icon icon={ChevronDown} color="currentColor" />
      </Button>
      <Popover
        className="admin-filter-popover"
        placement="bottom start"
        offset={4}
      >
        <Dialog
          aria-label={tr('common.feedback.filterByToLowerCase', {
            toLowerCase: label.toLowerCase(),
          })}
        >
          {searchable && (
            <SearchInput
              ariaLabel={tr('common.feedback.searchToLowerCase', {
                toLowerCase: label.toLowerCase(),
              })}
              placeholder={tr('common.actions.search')}
              {...searchInput}
              maxLength={64}
            />
          )}
          {isLoading || searchInput.pending ? (
            <p className="admin-filter-empty" role="status">
              <LoadingDots />
            </p>
          ) : filtered.length ? (
            <ListBox
              className="admin-filter-options"
              aria-label={label}
              items={filtered}
              selectionMode="single"
              selectionBehavior="replace"
              disallowEmptySelection
              selectedKeys={new Set([value])}
              onSelectionChange={(keys) => {
                if (keys === 'all') return
                const key = [...keys][0]
                if (key === undefined) return
                onChange(String(key))
                setOpen(false)
                searchInput.onClear()
              }}
              onAction={(key) => {
                if (String(key) === value) {
                  setOpen(false)
                  searchInput.onClear()
                }
              }}
            >
              {(option) => (
                <ListBoxItem
                  className="admin-filter-option"
                  id={option.id}
                  textValue={option.label}
                  isDisabled={option.isDisabled}
                >
                  {({ isSelected }) => (
                    <>
                      {option.icon && (
                        <span className="admin-filter-icon" aria-hidden="true">
                          {option.icon}
                        </span>
                      )}
                      <SharedOverflowText
                        className="admin-filter-label"
                        tabIndex={-1}
                        text={option.label}
                      />
                      {isSelected && (
                        <svg viewBox="0 0 16 16" aria-hidden="true">
                          <path d="m4 8 2.5 2.5L12 5" />
                        </svg>
                      )}
                    </>
                  )}
                </ListBoxItem>
              )}
            </ListBox>
          ) : (
            <p className="admin-filter-empty" role="status">
              {tr('common.empty.noResultsFound')}{' '}
            </p>
          )}
        </Dialog>
      </Popover>
    </DialogTrigger>
  )
}
