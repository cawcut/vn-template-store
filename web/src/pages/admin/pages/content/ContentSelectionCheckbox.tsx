import { Checkbox } from 'react-aria-components'

export function ContentSelectionCheckbox({ label }: { label: string }) {
  return (
    <Checkbox slot="selection" aria-label={label} className="content-checkbox">
      {({ isSelected, isIndeterminate }) => (
        <span className="admin-login-checkbox" aria-hidden="true">
          {isIndeterminate ? '−' : isSelected ? '✓' : ''}
        </span>
      )}
    </Checkbox>
  )
}
