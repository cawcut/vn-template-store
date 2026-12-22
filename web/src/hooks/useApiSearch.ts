import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createSearchDebounce } from './searchDebounce'

/** Keep editable text independent of the normalized URL/API query. */
export function useApiSearch(
  query: string,
  navigation: string,
  commit: (query: string) => void,
  deferTags = false
) {
  const [value, setValue] = useState(query)
  const valueRef = useRef(query)
  const previousNavigation = useRef(navigation)
  const [composing, setComposing] = useState(false)
  const composingRef = useRef(false)
  const [debounce] = useState(createSearchDebounce)
  const submitted = useRef<string | undefined>(undefined)
  const onCommit = useRef(commit)
  onCommit.current = commit
  function cancel() {
    debounce.cancel()
  }
  function submit(next = valueRef.current) {
    cancel()
    if (composingRef.current) return
    const normalized = next.trim()
    if (normalized !== query.trim()) {
      submitted.current = normalized
      onCommit.current(normalized)
    }
  }
  useLayoutEffect(() => {
    cancel()
    const changedScope = previousNavigation.current !== navigation
    previousNavigation.current = navigation
    if (changedScope || submitted.current !== query.trim()) {
      valueRef.current = query
      setValue(query)
      composingRef.current = false
      setComposing(false)
      submitted.current = undefined
    }
  }, [navigation, query])
  useEffect(() => {
    if (
      !composing &&
      !(deferTags && value.trimStart().startsWith('#')) &&
      value.trim() !== query.trim()
    ) {
      debounce.schedule(value, () => submit(value))
    }
    return cancel
  }, [value, query, composing, navigation, deferTags])
  function clear() {
    cancel()
    valueRef.current = ''
    setValue('')
    composingRef.current = false
    setComposing(false)
    submitted.current = ''
    onCommit.current('')
  }
  return {
    value,
    onChange: (next: string) => {
      valueRef.current = next
      setValue(next)
    },
    onSubmit: () => submit(),
    onClear: clear,
    onCompositionStart: () => {
      cancel()
      composingRef.current = true
      setComposing(true)
    },
    onCompositionEnd: () => {
      composingRef.current = false
      setComposing(false)
    },
    pending:
      !(deferTags && value.trimStart().startsWith('#')) &&
      value.trim() !== query.trim(),
  }
}
