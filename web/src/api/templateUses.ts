import { useCallback, useEffect, useSyncExternalStore } from 'react'
import { publicApi } from './showcase'
import { SHOWCASE_REQUEST_TIMEOUT_MS } from './networkError'

type Counter = { value: number | undefined; expires: number }
const counters = new Map<number, Counter>()
const subscribers = new Map<number, Set<() => void>>()
const loading = new Set<number>()
let timer: ReturnType<typeof setTimeout> | undefined

function remember(id: number, counter: Counter) {
  counters.delete(id)
  counters.set(id, counter)
  while (counters.size > 3000) counters.delete(counters.keys().next().value!)
  subscribers.get(id)?.forEach((notify) => notify())
}

function schedule(delay = 20) {
  if (timer) clearTimeout(timer)
  timer = undefined
  if (subscribers.size && document.visibilityState !== 'hidden')
    timer = setTimeout(refresh, Math.min(2_147_483_647, Math.max(20, delay)))
}

function scheduleNext() {
  const expires = [...subscribers.keys()]
    .filter((id) => !loading.has(id))
    .map((id) => counters.get(id)?.expires ?? 0)
  if (expires.length) schedule(Math.min(...expires) - Date.now())
}

function refresh() {
  timer = undefined
  if (document.visibilityState === 'hidden') return
  const now = Date.now()
  const ids = [...subscribers.keys()].filter(
    (id) => !loading.has(id) && (counters.get(id)?.expires ?? 0) <= now
  )
  for (let start = 0; start < ids.length; start += 100) {
    const batch = ids.slice(start, start + 100)
    batch.forEach((id) => loading.add(id))
    void publicApi
      .get<{
        items: { id: number; apply_num: number }[]
        refresh_after_ms: number
      }>('templates/uses', {
        params: { ids: batch.join(',') },
        timeout: SHOWCASE_REQUEST_TIMEOUT_MS,
        silentNetworkError: true,
      })
      .then(({ data }) => {
        const values = new Map(
          data.items.map((item) => [item.id, item.apply_num])
        )
        const expires = Date.now() + Math.max(1, data.refresh_after_ms)
        for (const id of batch) {
          const previous = counters.get(id)?.value
          const value = values.get(id)
          remember(id, {
            value:
              value === undefined ? previous : Math.max(value, previous ?? 0),
            expires,
          })
        }
      })
      .catch(() => {
        // Keep the rendered count during an outage and retry with a bounded delay.
        for (const id of batch)
          remember(id, {
            value: counters.get(id)?.value,
            expires: Date.now() + 30_000,
          })
      })
      .finally(() => {
        batch.forEach((id) => loading.delete(id))
        scheduleNext()
      })
  }
  scheduleNext()
}

function onVisibilityChange() {
  scheduleNext()
}

export function useTemplateUses(id: number | undefined, initial: number) {
  const subscribe = useCallback(
    (notify: () => void) => {
      if (!id || !Number.isSafeInteger(id)) return () => {}
      if (!subscribers.size)
        document.addEventListener('visibilitychange', onVisibilityChange)
      const listeners = subscribers.get(id) ?? new Set<() => void>()
      listeners.add(notify)
      subscribers.set(id, listeners)
      scheduleNext()
      return () => {
        listeners.delete(notify)
        if (!listeners.size) subscribers.delete(id)
        if (!subscribers.size) {
          if (timer) clearTimeout(timer)
          timer = undefined
          document.removeEventListener('visibilitychange', onVisibilityChange)
        }
      }
    },
    [id]
  )
  const getSnapshot = useCallback(
    () => (id ? counters.get(id)?.value : undefined),
    [id]
  )
  const value = useSyncExternalStore(subscribe, getSnapshot, () => undefined)
  useEffect(() => {
    if (!id) return
    const current = counters.get(id)
    if (current?.value === undefined || initial > current.value)
      remember(id, { value: initial, expires: current?.expires ?? 0 })
  }, [id, initial])
  return value ?? initial
}
