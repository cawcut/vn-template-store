import { SharedOverflowText } from '../SharedOverflowText'
import { SkeletonLoader, SkeletonBlock } from '../Skeleton'
import { LoadingDots } from '../LoadingDots'
import { translate as tr, useT } from '../../i18n/runtime'
import { FieldLabel } from '../FieldLabel'
import type { ReactNode } from 'react'
import { Check, ChevronDown } from 'lucide-react'
import { Icon } from '../Icon'
import {
  Button,
  Label,
  ListBox,
  ListBoxItem,
  Popover,
  Select as AriaSelect,
  SelectValue,
  Text,
} from 'react-aria-components'
import './styles.css'

export type SelectOption = {
  id: string
  label: string
  icon?: ReactNode
  isDisabled?: boolean
}
export function Select({
  selectedKey,
  onSelectionChange,
  options,
  label,
  description,
  ariaLabel,
  placeholder = tr('common.feedback.selectAnOption'),
  isDisabled = false,
  isLoading = false,
  isInvalid = false,
  isRequired = false,
}: {
  selectedKey: string | null
  onSelectionChange: (key: string) => void
  options: SelectOption[]
  label?: string
  description?: ReactNode
  ariaLabel?: string
  placeholder?: string
  isLoading?: boolean
  isDisabled?: boolean
  isInvalid?: boolean
  isRequired?: boolean
}) {
  const tr = useT()

  const selectedOption = options.find((option) => option.id === selectedKey)
  return (
    <AriaSelect
      className="admin-selector"
      data-loading={isLoading || undefined}
      aria-label={ariaLabel}
      selectedKey={selectedKey}
      onSelectionChange={(key) => {
        if (!isLoading && key !== null) onSelectionChange(String(key))
      }}
      placeholder={placeholder}
      isDisabled={isDisabled}
      isInvalid={isInvalid}
      isRequired={isRequired}
    >
      {label &&
        (description || isRequired ? (
          <FieldLabel
            isRequired={isRequired}
            description={description}
            className="admin-selector-label"
          >
            {label}
          </FieldLabel>
        ) : (
          <Label className="admin-selector-label">{label}</Label>
        ))}
      <Button
        className="admin-selector-trigger"
        aria-busy={isLoading || undefined}
      >
        {isLoading && (
          <SkeletonLoader
            className="admin-selector-trigger-skeleton"
            aria-hidden="true"
          >
            <SkeletonBlock width="100%" height="100%" />
          </SkeletonLoader>
        )}
        <SelectValue className="admin-selector-value">
          {({ selectedText, isPlaceholder }) =>
            isLoading ? null : isPlaceholder ? (
              placeholder
            ) : (
              <span className="admin-selector-content">
                {selectedOption?.icon && (
                  <span className="admin-selector-icon" aria-hidden="true">
                    {selectedOption.icon}
                  </span>
                )}
                <SharedOverflowText
                  className="admin-selector-text"
                  tabIndex={-1}
                  text={selectedText}
                />
              </span>
            )
          }
        </SelectValue>
        <Icon icon={ChevronDown} />
      </Button>
      <Popover
        className="admin-selector-popover"
        placement="bottom start"
        offset={4}
      >
        <ListBox
          className="admin-selector-options"
          items={
            isLoading
              ? [
                  {
                    id: '__loading__',
                    label: tr('common.feedback.loading'),
                    isDisabled: true,
                  },
                ]
              : options
          }
          aria-busy={isLoading || undefined}
          aria-label={ariaLabel ?? label ?? tr('common.feedback.options')}
        >
          {(option) => (
            <ListBoxItem
              id={option.id}
              textValue={option.label}
              isDisabled={isLoading || option.isDisabled}
              className="admin-selector-option"
            >
              {({ isSelected }) =>
                isLoading ? (
                  <div className="admin-selector-loading">
                    <LoadingDots />
                  </div>
                ) : (
                  <>
                    <Icon
                      icon={Check}
                      className="admin-selector-check"
                      data-selected={isSelected || undefined}
                    />
                    <Text slot="label" className="admin-selector-content">
                      {option.icon && (
                        <span
                          className="admin-selector-icon"
                          aria-hidden="true"
                        >
                          {option.icon}
                        </span>
                      )}
                      <SharedOverflowText
                        className="admin-selector-text"
                        tabIndex={-1}
                        text={option.label}
                      />
                    </Text>
                  </>
                )
              }
            </ListBoxItem>
          )}
        </ListBox>
      </Popover>
    </AriaSelect>
  )
}
