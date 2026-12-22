import { translate as tr, useT } from '../../../../i18n/runtime'
import { useRef } from 'react'
import { SettingsField } from '../../components/SettingsForm'
import { TagSuggestions } from '../../../../components/TagSuggestions'

export function KeywordField({
  label = tr('admin.keywordField.keyword'),
  value,
  onChange,
  description,
  maxLength = 30,
  required = false,
  disabled = false,
  multiple = false,
}: {
  label?: string
  value: string
  onChange: (value: string) => void
  description?: string
  maxLength?: number
  required?: boolean
  disabled?: boolean
  multiple?: boolean
}) {
  const tr = useT()

  const inputRef = useRef<HTMLInputElement>(null)
  const offset = multiple ? value.lastIndexOf(',') + 1 : 0
  const query = value.slice(offset).trimStart()
  return (
    <>
      <SettingsField
        label={label}
        value={value}
        onChange={onChange}
        description={description}
        maxLength={maxLength}
        isRequired={required}
        isDisabled={disabled}
        inputRef={inputRef}
        placeholder={tr('admin.keywordField.typeToSearchTags')}
        validate={(text) =>
          text.length > maxLength
            ? tr('common.validation.maxLength', { label, count: maxLength })
            : required && !text.trim()
              ? tr('common.validation.required', { label })
              : !multiple && text.includes(',')
                ? tr('admin.keywordField.theKeywordCannotContainAComma')
                : null
        }
      />
      {!disabled && (
        <TagSuggestions
          value={query}
          inputRef={inputRef}
          selected={value
            .split(',')
            .map((part) => part.trim())
            .filter(Boolean)}
          admin
          anchorToInput
          onSelect={(tag) =>
            onChange(offset ? `${value.slice(0, offset)} ${tag}` : tag)
          }
        />
      )}
    </>
  )
}
