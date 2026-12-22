import { useEffect, useRef, useState } from 'react'
/** Merge refreshed unedited fields while retaining local edits and a current Cancel baseline. */
export function useServerDraft<T extends object>(server: T | undefined) {
  const previous = useRef<T | undefined>(undefined)
  const [draft, setDraft] = useState<T>()
  const [baseline, setBaseline] = useState<T>()
  useEffect(() => {
    if (!server) return
    const old = previous.current
    previous.current = server
    setBaseline(server)
    setDraft((current) => {
      if (!old || !current) return server
      const next = { ...server }
      for (const key of Object.keys(current) as (keyof T)[])
        if (!Object.is(current[key], old[key])) next[key] = current[key]
      return next
    })
  }, [server])
  const accept = (value: Partial<T>) => {
    previous.current = { ...previous.current, ...value } as T
    setBaseline((current) => current && { ...current, ...value })
    setDraft((current) => current && { ...current, ...value })
  }
  return {
    draft,
    baseline,
    setDraft,
    accept,
    cancel: () => setDraft(previous.current),
  }
}
