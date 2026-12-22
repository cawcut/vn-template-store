import { translate as tr, useT } from '../../i18n/runtime'
import { pluralize } from '../../utils/pluralize'
import { useContext } from 'react'
import { FieldEditingContext } from '../TextField'
import { FieldError } from 'react-aria-components'
import './styles.css'

/** React Aria associates this message with the field and shows it on validation. */
export function InputError({
  label,
  maxLength,
  errorMessage,
}: {
  label: string
  maxLength?: number
  errorMessage?: string
}) {
  const tr = useT()

  const editing = useContext(FieldEditingContext)
  return (
    <FieldError
      className="admin-input-error"
      style={editing ? { display: 'none' } : undefined}
    >
      {({ validationDetails, validationErrors }) => {
        if (errorMessage) return errorMessage
        if (validationDetails.valueMissing)
          return tr('common.validation.required', { label })
        if (validationDetails.tooLong && maxLength)
          return tr('common.validation.maxLength', { label, count: maxLength })
        if (validationDetails.typeMismatch)
          return tr('common.validation.typeMismatch', {
            label: label.toLowerCase(),
          })
        if (validationDetails.badInput)
          return tr('common.validation.enterAValidNumber')
        if (validationDetails.rangeUnderflow)
          return tr('common.validation.nonNegative', { label })
        if (validationDetails.rangeOverflow)
          return tr('common.validation.maximum', { label })
        if (validationDetails.stepMismatch)
          return tr('common.validation.invalidValue', { label })
        return (
          validationErrors.join(' ') ||
          tr('common.validation.typeMismatch', { label: label.toLowerCase() })
        )
      }}
    </FieldError>
  )
}
