import { passwordPolicyError } from '../../../../../src/password-policy'
import { useState } from 'react'
import { Button, Input, Text } from 'react-aria-components'
import { Eye, EyeOff } from 'lucide-react'
import { Icon } from '../../../components/Icon'
import { TextField } from '../../../components/TextField'
import { InputError } from '../../../components/InputError'
import { FieldLabel } from '../../../components/FieldLabel'
import { useT } from '../../../i18n/runtime'

export function usePasswordForm() {
  const tr = useT()
  const [values, setValues] = useState({ current: '', next: '', confirm: '' })
  const [errors, setErrors] = useState<
    Partial<Record<keyof typeof values, string>>
  >({})
  function validate(key: keyof typeof values) {
    const value = values[key]
    let error = value
      ? key === 'current'
        ? errors.current || ''
        : ''
      : tr('common.validation.required', {
          label: tr(`admin.passwordForm.${key}`),
        })
    if (value && key === 'next') {
      const policyError = passwordPolicyError(value)
      if (policyError) error = tr(`admin.passwordForm.${policyError}`)
      else if (value === values.current)
        error = tr('admin.passwordForm.samePassword')
    }
    if (value && key === 'confirm' && value !== values.next)
      error = tr('admin.passwordForm.mismatch')
    setErrors((previous) => ({ ...previous, [key]: error }))
  }
  return {
    values,
    errors,
    validate,
    valid:
      !!values.current &&
      !passwordPolicyError(values.next) &&
      values.next !== values.current &&
      values.next === values.confirm,
    update(key: keyof typeof values, value: string) {
      setValues((previous) => ({ ...previous, [key]: value }))
      setErrors((previous) => ({
        ...previous,
        [key]: '',
        ...(key === 'next' ? { confirm: '' } : {}),
        ...(key === 'current' ? { next: '' } : {}),
      }))
    },
    reset() {
      setValues({ current: '', next: '', confirm: '' })
      setErrors({})
    },
    serverError(cause: unknown) {
      const code = (cause as { code?: string }).code
      if (code === 'wrong_password') {
        setErrors((previous) => ({
          ...previous,
          current: tr('admin.passwordForm.incorrect'),
        }))
        return true
      }
      if (code === 'weak_password' || code === 'same_password') {
        setErrors((previous) => ({
          ...previous,
          next: tr(
            code === 'same_password'
              ? 'admin.passwordForm.samePassword'
              : `admin.passwordForm.${passwordPolicyError(values.next) || 'lengthError'}`
          ),
        }))
        return true
      }
      return false
    },
  }
}

export function PasswordFields({
  form,
  busy,
}: {
  form: ReturnType<typeof usePasswordForm>
  busy: boolean
}) {
  const tr = useT()
  return (
    <>
      {(['current', 'next', 'confirm'] as const).map((key) => (
        <PasswordField
          key={key}
          label={tr(`admin.passwordForm.${key}`)}
          value={form.values[key]}
          onChange={(value) => form.update(key, value)}
          onBlur={() => form.validate(key)}
          error={form.errors[key]}
          busy={busy}
          autoComplete={key === 'current' ? 'current-password' : 'new-password'}
          description={
            key === 'next' ? tr('admin.passwordForm.rules') : undefined
          }
        />
      ))}
    </>
  )
}

function PasswordField({
  label,
  value,
  onChange,
  onBlur,
  error,
  busy,
  autoComplete,
  description,
}: {
  label: string
  value: string
  onChange: (value: string) => void
  onBlur: () => void
  error?: string
  busy: boolean
  autoComplete: string
  description?: string
}) {
  const tr = useT()
  const [visible, setVisible] = useState(false)
  return (
    <TextField
      className="admin-field admin-password-field"
      value={value}
      onChange={onChange}
      isRequired
      isDisabled={busy}
      isInvalid={!!error}
      validationBehavior="aria"
    >
      <FieldLabel isRequired>{label}</FieldLabel>
      <span className="admin-password-wrap">
        <Input
          type={visible ? 'text' : 'password'}
          autoComplete={autoComplete}
          onBlur={onBlur}
        />
        <Button
          type="button"
          isDisabled={busy}
          aria-label={tr(
            visible
              ? 'admin.loginPage.hidePassword'
              : 'admin.loginPage.showPassword'
          )}
          onPress={() => setVisible((value) => !value)}
        >
          <Icon icon={visible ? Eye : EyeOff} />
        </Button>
      </span>
      {description && !error && (
        <Text slot="description" className="admin-settings-description">
          {description}
        </Text>
      )}
      <InputError label={label} errorMessage={error} />
    </TextField>
  )
}
