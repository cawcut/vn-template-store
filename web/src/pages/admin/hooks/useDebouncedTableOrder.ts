import {
  useEffect,
  useRef,
  useState,
  type Dispatch,
  type SetStateAction,
  type MutableRefObject,
} from 'react'
import { showErrorToast } from '../../../components/Toast/queue'
import { translate } from '../../../i18n/runtime'

type Row = { id: number }
const idsOf = (items: Row[]) => items.map((item) => item.id)
const equal = (a: number[], b: number[]) =>
  a.length === b.length && a.every((id, index) => id === b[index])
export function mergeTableOrder<T extends Row>(items: T[], ids: number[]) {
  const positions = new Map(ids.map((id, index) => [id, index]))
  return [...items].sort(
    (a, b) =>
      (positions.get(a.id) ?? Infinity) - (positions.get(b.id) ?? Infinity)
  )
}

/** Optimistic manual ordering with a trailing debounce and one write at a time. */
export function useDebouncedTableOrder<T extends Row>(options: {
  scope: string
  items: T[]
  setItems: Dispatch<SetStateAction<T[]>>
  requestVersion: MutableRefObject<number>
  blocked: () => boolean
  write: (items: T[]) => Promise<unknown>
  load: () => Promise<void>
  onSaved?: (items: T[]) => void
  onRollback?: (ids: number[]) => void
}) {
  const latest = useRef(options)
  latest.current = options
  const draft = useRef<T[] | null>(null)
  const confirmed = useRef<number[]>([])
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const writing = useRef(false)
  const ready = useRef(false)
  const revision = useRef(0)
  const lifecycle = useRef(0)
  const waiters = useRef<
    { resolve: () => void; reject: (cause: unknown) => void }[]
  >([])
  const [pending, setPending] = useState(false)
  const settle = (cause?: unknown) => {
    const requests = waiters.current.splice(0)
    for (const request of requests)
      cause ? request.reject(cause) : request.resolve()
  }
  useEffect(() => {
    lifecycle.current++
    draft.current = null
    writing.current = false
    ready.current = false
    setPending(false)
    return () => {
      lifecycle.current++
      clearTimeout(timer.current)
      settle()
    }
  }, [options.scope])
  const finish = async (saved: T[]) => {
    const generation = lifecycle.current
    const scope = latest.current.scope
    draft.current = null
    setPending(false)
    latest.current.onSaved?.(saved)
    const completed = waiters.current.splice(0)
    try {
      await latest.current.load()
    } catch (cause) {
      if (lifecycle.current === generation && latest.current.scope === scope)
        showErrorToast(cause)
    }
    for (const request of completed) request.resolve()
  }
  const flush = async () => {
    if (writing.current || !ready.current || !draft.current) return
    ready.current = false
    if (equal(idsOf(draft.current), confirmed.current)) {
      latest.current.requestVersion.current++
      await finish(draft.current)
      return
    }
    writing.current = true
    const sent = draft.current
    const sentRevision = revision.current
    const generation = lifecycle.current
    const scope = latest.current.scope
    const valid = () =>
      lifecycle.current === generation && latest.current.scope === scope
    let failure: unknown
    try {
      await latest.current.write(sent)
      if (valid()) confirmed.current = idsOf(sent)
    } catch (cause) {
      failure = cause
      if (valid()) showErrorToast(cause)
    } finally {
      if (valid()) {
        writing.current = false
        if (revision.current !== sentRevision) {
          if (ready.current) void flushRef.current()
        } else {
          latest.current.requestVersion.current++
          draft.current = null
          setPending(false)
          if (failure) {
            latest.current.onRollback?.(confirmed.current)
            latest.current.setItems((current) =>
              mergeTableOrder(current, confirmed.current)
            )
            settle(failure)
            try {
              await latest.current.load()
            } catch (cause) {
              if (valid()) showErrorToast(cause)
            }
          } else {
            await finish(sent)
          }
        }
      }
    }
  }
  const flushRef = useRef(flush)
  flushRef.current = flush
  const schedule = (next: T[]) => {
    if (latest.current.blocked())
      return Promise.reject(
        new Error(
          translate('admin.useContentList.anotherOperationIsStillInProgress')
        )
      )
    if (!draft.current) confirmed.current = idsOf(latest.current.items)
    latest.current.requestVersion.current++
    revision.current++
    draft.current = next
    latest.current.setItems(next)
    clearTimeout(timer.current)
    timer.current = undefined
    ready.current = false
    const request = new Promise<void>((resolve, reject) => {
      waiters.current.push({ resolve, reject })
    })
    if (!writing.current && equal(idsOf(next), confirmed.current)) {
      draft.current = null
      setPending(false)
      settle()
      return request
    }
    setPending(true)
    timer.current = setTimeout(() => {
      timer.current = undefined
      ready.current = true
      void flushRef.current()
    }, 400)
    return request
  }
  return {
    schedule,
    pending,
    isPending: () => draft.current !== null,
    overlay: (items: T[]) =>
      draft.current ? mergeTableOrder(items, idsOf(draft.current)) : items,
  }
}
