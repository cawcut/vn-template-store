import { useId, type ReactNode, type RefObject } from 'react'
import { Input, TextArea } from 'react-aria-components'
import { TextField } from '../../../../components/TextField'
import { FieldLabel } from '../../../../components/FieldLabel'
import { InputError } from '../../../../components/InputError'
import './styles.css'

export function SettingsSection({
  title,
  children,
  hideHeading = false,
  description,
}: {
  title: string
  hideHeading?: boolean
  description?: string
  children: ReactNode
}) {
  const id = useId()
  return (
    <section
      className="admin-settings-section"
      aria-labelledby={id}
      data-hide-heading={hideHeading || undefined}
    >
      <h2 id={id} data-has-description={Boolean(description) || undefined}>
        {title}
      </h2>
      {description && (
        <p className="admin-settings-section-description">{description}</p>
      )}
      <div className="admin-settings-fields">{children}</div>
    </section>
  )
}
export function SettingsField({
  label,
  value,
  onChange,
  type = 'text',
  autoComplete,
  description,
  isReadOnly = false,
  isDisabled = false,
  isRequired = false,
  multiline = false,
  maxLength,
  validate,
  placeholder,
  autoFocus,
  inputRef,
}: {
  label: string
  value: string
  onChange?: (value: string) => void
  type?: string
  autoComplete?: string
  description?: string
  isReadOnly?: boolean
  isDisabled?: boolean
  isRequired?: boolean
  multiline?: boolean
  maxLength?: number
  validate?: (value: string) => string | null
  placeholder?: string
  autoFocus?: boolean
  inputRef?: RefObject<HTMLInputElement | null>
}) {
  return (
    <TextField
      className="admin-settings-field"
      data-multiline={multiline || undefined}
      value={value}
      onChange={onChange}
      isReadOnly={isReadOnly}
      isDisabled={isDisabled}
      isRequired={isRequired}
      validate={validate}
    >
      <FieldLabel
        className="admin-settings-label"
        description={description}
        isRequired={isRequired}
        fontSize="var(--font-size-medium)"
      >
        {label}
      </FieldLabel>
      <div className="admin-settings-control">
        {multiline ? (
          <TextArea
            rows={3}
            maxLength={maxLength}
            placeholder={placeholder}
            autoFocus={autoFocus}
          />
        ) : (
          <Input
            style={isReadOnly ? { caretColor: 'transparent' } : undefined}
            ref={inputRef}
            placeholder={placeholder}
            autoFocus={autoFocus}
            type={type}
            autoComplete={autoComplete}
            maxLength={maxLength}
          />
        )}
        <InputError label={label} maxLength={maxLength} />
      </div>
    </TextField>
  )
}
export function SettingsRow({
  label,
  children,
  description,
  interactiveDescription = false,
  multiline = false,
}: {
  label: string
  children: ReactNode
  description?: ReactNode
  interactiveDescription?: boolean
  multiline?: boolean
}) {
  return (
    <div
      className="admin-settings-field"
      data-multiline={multiline || undefined}
    >
      <FieldLabel
        className="admin-settings-label"
        description={description}
        interactiveDescription={interactiveDescription}
        isStatic
        fontSize="var(--font-size-medium)"
      >
        {label}
      </FieldLabel>
      <div className="admin-settings-control">{children}</div>
    </div>
  )
}
