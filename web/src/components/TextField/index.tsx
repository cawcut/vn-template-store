import { createContext, useEffect, useLayoutEffect, useState } from 'react'
import {
  TextField as AriaTextField,
  type TextFieldProps,
} from 'react-aria-components'

export const FieldEditingContext = createContext(false)

/** Dismiss a previous validation message while the user corrects the field. */
export function TextField({ onChange, onBlur, ...props }: TextFieldProps) {
  const [editing, setEditing] = useState(false)
  // Side-panel values travel through the panel host. Keep the input's own
  // controlled value synchronous so React never restores an older value and
  // cancels the browser's active IME composition.
  const [inputValue, setInputValue] = useState(props.value)
  useLayoutEffect(() => {
    setInputValue(props.value)
  }, [props.value])
  useEffect(() => {
    if (props.isInvalid) setEditing(false)
  }, [props.isInvalid])
  return (
    <FieldEditingContext.Provider value={editing}>
      <AriaTextField
        {...props}
        value={props.value === undefined ? undefined : inputValue}
        onChange={(value) => {
          setInputValue(value)
          setEditing(true)
          onChange?.(value)
        }}
        onBlur={(event) => {
          setEditing(false)
          onBlur?.(event)
        }}
      />
    </FieldEditingContext.Provider>
  )
}
