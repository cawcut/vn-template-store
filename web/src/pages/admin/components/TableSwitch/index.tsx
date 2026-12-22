import { useEffect, useRef, useState } from 'react'
import { Switch } from 'react-aria-components'

/** Optimistic trailing debounce, with at most one request per switch in flight. */
export function TableSwitch({
  isSelected,
  isDisabled = false,
  onCommit,
  onPendingChange,
  onError,
  'aria-label': ariaLabel,
}: {
  isSelected: boolean
  isDisabled?: boolean
  onPendingChange?: (pending: boolean, userAction: boolean) => void
  onCommit: (value: boolean) => Promise<void>
  onError: (cause: unknown) => void
  'aria-label': string
}) {
  const [draft, setDraft] = useState(isSelected)
  const [saving, setSaving] = useState(false)
  const desired = useRef(isSelected)
  const confirmed = useRef(isSelected)
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const locked = useRef(false)
  const ready = useRef(false)
  const mounted = useRef(true)
  const latest = useRef({
    isSelected,
    isDisabled,
    onCommit,
    onError,
    onPendingChange,
  })
  latest.current = {
    isSelected,
    isDisabled,
    onCommit,
    onError,
    onPendingChange,
  }
  const flush = async () => {
    if (
      !mounted.current ||
      locked.current ||
      !ready.current ||
      latest.current.isDisabled
    )
      return
    ready.current = false
    const value = desired.current
    if (value === confirmed.current) {
      latest.current.onPendingChange?.(false, false)
      return
    }
    locked.current = true
    setSaving(true)
    try {
      await latest.current.onCommit(value)
      confirmed.current = value
    } catch (cause) {
      if (mounted.current) {
        latest.current.onError(cause)
        if (desired.current === value) {
          desired.current = confirmed.current
          setDraft(confirmed.current)
        }
      }
    } finally {
      locked.current = false
      if (mounted.current) {
        setSaving(false)
        if (desired.current === confirmed.current) {
          clearTimeout(timer.current)
          timer.current = undefined
          ready.current = false
        }
        latest.current.onPendingChange?.(
          timer.current !== undefined ||
            ready.current ||
            desired.current !== confirmed.current,
          false
        )
        if (ready.current) void flush()
      }
    }
  }
  const flushRef = useRef(flush)
  flushRef.current = flush
  useEffect(() => {
    if (!locked.current && timer.current === undefined && !ready.current) {
      confirmed.current = isSelected
      desired.current = isSelected
      setDraft(isSelected)
    }
    if (!isDisabled && ready.current) void flushRef.current()
  }, [isSelected, isDisabled])
  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
      clearTimeout(timer.current)
      latest.current.onPendingChange?.(false, false)
    }
  }, [])
  return (
    <Switch
      className="category-switch"
      aria-label={ariaLabel}
      aria-busy={saving || undefined}
      isSelected={draft}
      isDisabled={isDisabled}
      onChange={(value) => {
        if (latest.current.isDisabled) return
        desired.current = value
        setDraft(value)
        clearTimeout(timer.current)
        timer.current = undefined
        ready.current = false
        latest.current.onPendingChange?.(
          locked.current || value !== confirmed.current,
          true
        )
        if (!locked.current && value === confirmed.current) return
        timer.current = setTimeout(() => {
          timer.current = undefined
          ready.current = true
          void flushRef.current()
        }, 400)
      }}
    >
      <span className="category-switch-track">
        <span />
      </span>
    </Switch>
  )
}
