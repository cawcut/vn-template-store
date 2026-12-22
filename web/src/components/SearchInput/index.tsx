import { translate as tr, useT } from '../../i18n/runtime'

import { Search, X } from 'lucide-react'
import { Icon } from '../Icon'
import type { RefObject, CompositionEventHandler } from 'react'
import { Button, Input, SearchField } from 'react-aria-components'
import './styles.css'

export function SearchInput({
  value,
  onChange,
  placeholder = tr('common.actions.search'),
  ariaLabel = placeholder,
  isDisabled = false,
  appearance = 'default',
  onSubmit,
  onClear,
  onCompositionStart,
  onCompositionEnd,
  maxLength,
  className,
  inputRef,
}: {
  inputRef?: RefObject<HTMLInputElement | null>
  value: string
  onChange: (value: string) => void
  placeholder?: string
  ariaLabel?: string
  isDisabled?: boolean
  appearance?: 'default' | 'showcase'
  onSubmit?: () => void
  onClear?: () => void
  onCompositionStart?: CompositionEventHandler<HTMLInputElement>
  onCompositionEnd?: CompositionEventHandler<HTMLInputElement>
  maxLength?: number
  className?: string
}) {
  const tr = useT()

  return (
    <SearchField
      className={[
        appearance === 'showcase' ? 'showcase-search' : 'admin-search-input',
        className,
      ]
        .filter(Boolean)
        .join(' ')}
      aria-label={ariaLabel}
      value={value}
      onChange={onChange}
      isDisabled={isDisabled}
      onSubmit={onSubmit}
      onClear={onClear}
    >
      <Icon
        icon={Search}
        className={
          appearance === 'showcase' ? 'showcase-search-icon' : undefined
        }
      />
      <Input
        ref={inputRef}
        placeholder={placeholder}
        maxLength={maxLength}
        onCompositionStart={onCompositionStart}
        onCompositionEnd={onCompositionEnd}
      />
      {value && (
        <Button
          className={
            appearance === 'showcase' ? 'showcase-search-clear' : undefined
          }
          aria-label={tr('common.actions.clearSearchSentenceCase')}
        >
          <Icon icon={X} />
        </Button>
      )}
    </SearchField>
  )
}
