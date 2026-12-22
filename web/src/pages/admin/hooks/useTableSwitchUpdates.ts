import { showErrorToast } from '../../../components/Toast/queue'
import { translate } from '../../../i18n/runtime'
import {
  useEffect,
  useRef,
  useState,
  type Dispatch,
  type SetStateAction,
  type MutableRefObject,
} from 'react'

type Row = { id: number }
/** Field-scoped optimistic writes: independent switches never replace each other's state. */
export function useTableSwitchUpdates<T extends Row>(options: {
  scope: string
  items: T[]
  setItems: Dispatch<SetStateAction<T[]>>
  load: () => Promise<void>
  requestVersion: MutableRefObject<number>
  setLoading?: Dispatch<SetStateAction<boolean>>
  blocked: () => boolean
  transform?: (items: T[]) => T[]
  onChange?: (id: number, changes: Partial<T>) => void
}) {
  const latest = useRef(options)
  latest.current = options
  const pending = useRef(new Map<number, Partial<T>>())
  const active = useRef(0)
  const intents = useRef(new Set<string>())
  const quietUntil = useRef(0)
  const needsRefresh = useRef(false)
  const refreshing = useRef(false)
  const refreshTimer = useRef<ReturnType<typeof setTimeout> | undefined>(
    undefined
  )
  const [saving, setSaving] = useState(false)
  const live = useRef(true)
  const refreshRequest = useRef<number | undefined>(undefined)
  const lifecycle = useRef(0)
  useEffect(() => {
    live.current = true
    const generation = ++lifecycle.current
    pending.current.clear()
    active.current = 0
    intents.current.clear()
    needsRefresh.current = false
    refreshing.current = false
    refreshRequest.current = undefined
    quietUntil.current = 0
    clearTimeout(refreshTimer.current)
    setSaving(false)
    return () => {
      live.current = false
      if (lifecycle.current === generation) lifecycle.current++
      clearTimeout(refreshTimer.current)
    }
  }, [options.scope])
  const scheduleRefresh = () => {
    clearTimeout(refreshTimer.current)
    refreshTimer.current = undefined
    if (
      !live.current ||
      !needsRefresh.current ||
      active.current ||
      intents.current.size
    )
      return
    const generation = lifecycle.current
    const scope = latest.current.scope
    const valid = () =>
      live.current &&
      lifecycle.current === generation &&
      latest.current.scope === scope
    refreshTimer.current = setTimeout(
      () => {
        refreshTimer.current = undefined
        if (
          !valid() ||
          !needsRefresh.current ||
          active.current ||
          intents.current.size
        )
          return
        needsRefresh.current = false
        pending.current.clear()
        refreshing.current = true
        const refresh = latest.current.load()
        const request = latest.current.requestVersion.current
        refreshRequest.current = request
        void refresh
          .catch((cause) => {
            if (valid() && request === latest.current.requestVersion.current)
              showErrorToast(cause)
          })
          .finally(() => {
            if (!valid()) return
            if (refreshRequest.current === request) {
              refreshRequest.current = undefined
              refreshing.current = false
            }
            if (request === latest.current.requestVersion.current)
              latest.current.setLoading?.(false)
          })
      },
      Math.max(0, quietUntil.current - Date.now())
    )
  }
  // Receive intent immediately, including a switch still waiting for its own debounce.
  const track = (key: string, waiting: boolean, userAction: boolean) => {
    if (!live.current || latest.current.scope !== options.scope) return
    if (userAction) {
      quietUntil.current = Date.now() + 400
      latest.current.requestVersion.current++
      if (refreshing.current) needsRefresh.current = true
    }
    if (waiting) intents.current.add(key)
    else intents.current.delete(key)
    setSaving(active.current > 0 || intents.current.size > 0)
    scheduleRefresh()
  }
  const overlay = (items: T[]) =>
    items.map((item) => ({ ...item, ...pending.current.get(item.id) }))
  const commit = async (
    id: number,
    changes: Partial<T>,
    write: () => Promise<unknown>
  ) => {
    if (latest.current.blocked())
      throw new Error(
        translate('admin.useContentList.anotherOperationIsStillInProgress')
      )
    const generation = lifecycle.current
    const scope = latest.current.scope
    const valid = () =>
      live.current &&
      lifecycle.current === generation &&
      latest.current.scope === scope
    const previous = latest.current.items.find((item) => item.id === id)
    const rollback = Object.fromEntries(
      Object.keys(changes).map((key) => [key, previous?.[key as keyof T]])
    ) as Partial<T>
    const patch = (values: Partial<T>) => {
      latest.current.setItems((current) => {
        const next = current.map((item) =>
          item.id === id ? { ...item, ...values } : item
        )
        return latest.current.transform?.(next) ?? next
      })
    }
    latest.current.requestVersion.current++
    pending.current.set(id, { ...pending.current.get(id), ...changes })
    active.current++
    needsRefresh.current = true
    clearTimeout(refreshTimer.current)
    setSaving(true)
    patch(changes)
    latest.current.onChange?.(id, changes)
    try {
      await write()
    } catch (cause) {
      if (valid()) {
        pending.current.set(id, { ...pending.current.get(id), ...rollback })
        patch(rollback)
      }
      throw cause
    } finally {
      if (valid()) {
        latest.current.requestVersion.current++
        active.current--
        setSaving(active.current > 0 || intents.current.size > 0)
        scheduleRefresh()
      }
    }
  }
  return {
    commit,
    overlay,
    track,
    saving,
    isSaving: () => active.current > 0 || intents.current.size > 0,
  }
}
