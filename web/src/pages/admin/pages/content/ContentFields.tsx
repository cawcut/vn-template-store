import { useId } from 'react'
import { translate as tr, useT } from '../../../../i18n/runtime'
import { FieldLabel } from '../../../../components/FieldLabel'
import type { RefObject, ReactNode } from 'react'
import { Input, Label, TextArea, Switch } from 'react-aria-components'
import { TextField } from '../../../../components/TextField'
import { InputError } from '../../../../components/InputError'

export function ContentTextField({
  label,
  description,
  value,
  onChange,
  maxLength,
  required = false,
  multiline = false,
  disabled = false,
  errorMessage,
  validate,
  inputRef,
  placeholder,
  showCount = false,
}: {
  showCount?: boolean
  placeholder?: string
  inputRef?: RefObject<HTMLInputElement | null>
  label: string
  description?: ReactNode
  value: string
  onChange: (value: string) => void
  maxLength: number
  required?: boolean
  multiline?: boolean
  disabled?: boolean
  errorMessage?: string
  validate?: (value: string) => string | null
}) {
  const tr = useT()
  return (
    <TextField
      className="admin-field category-property-row"
      value={value}
      onChange={onChange}
      isRequired={required}
      isDisabled={disabled}
      isInvalid={errorMessage ? true : undefined}
      validate={(text) =>
        required && !text.trim()
          ? tr('common.validation.required', { label })
          : (validate?.(text) ?? null)
      }
    >
      {description ? (
        <FieldLabel description={description}>{label}</FieldLabel>
      ) : (
        <Label>{label}</Label>
      )}
      {multiline ? (
        showCount ? (
          <div className="content-counted-textarea">
            <TextArea maxLength={maxLength} placeholder={placeholder} />
            <span className="content-character-count">
              {value.length} / {maxLength}
            </span>
          </div>
        ) : (
          <TextArea maxLength={maxLength} placeholder={placeholder} />
        )
      ) : (
        <Input ref={inputRef} maxLength={maxLength} placeholder={placeholder} />
      )}
      <InputError
        label={label}
        maxLength={maxLength}
        errorMessage={errorMessage}
      />
    </TextField>
  )
}
export function ContentSwitch({
  label,
  description,
  value,
  onChange,
  disabled,
}: {
  label: string
  description?: ReactNode
  value: boolean
  onChange: (value: boolean) => void
  disabled: boolean
}) {
  const labelId = useId()
  const control = (
    <Switch
      className={`category-switch ${description ? 'category-property-value' : 'category-property-row'}`}
      aria-labelledby={description ? labelId : undefined}
      isSelected={value}
      onChange={onChange}
      isDisabled={disabled}
    >
      {!description && <span>{label}</span>}
      <span className="category-property-value">
        <span className="category-switch-track">
          <span />
        </span>
      </span>
    </Switch>
  )
  return description ? (
    <div className="category-property-row">
      <FieldLabel id={labelId} isStatic description={description}>
        {label}
      </FieldLabel>
      {control}
    </div>
  ) : (
    control
  )
}
