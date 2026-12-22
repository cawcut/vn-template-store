import { useEffect, useRef, useState } from 'react'

/** Adopt external saves while preserving a field the user has already edited. */
export function useSynchronizedDraft<T>(value: T) {
  const baseline = useRef(value)
  const [draft, setDraft] = useState(value)
  useEffect(() => {
    const previous = baseline.current
    baseline.current = value
    setDraft((current) => (Object.is(current, previous) ? value : current))
  }, [value])
  return [draft, setDraft] as const
}
