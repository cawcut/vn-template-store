import {
  mergeTableOrder,
  useDebouncedTableOrder,
} from '../../hooks/useDebouncedTableOrder'
import { useTableSwitchUpdates } from '../../hooks/useTableSwitchUpdates'
import { translate as tr, useT } from '../../../../i18n/runtime'
import { useDebugEmpty } from '../../hooks/useDebugEmpty'
import { useCallback, useEffect, useRef, useState } from 'react'
import { hotFirst, isHot } from './contentOrder'
import type { Selection } from 'react-aria-components'
import {
  contentApi,
  type ContentKind,
  type ManagedItem,
} from '../../api/content'

export function useContentList(kind: ContentKind, holdOrder = false) {
  const tr = useT()

  const debugEmpty = useDebugEmpty()
  const [items, setItems] = useState<ManagedItem[]>([])
  const sourceOrder = useRef(new Map<number, number>())
  const grouped = (values: ManagedItem[]) =>
    hotFirst(
      [...values].sort(
        (a, b) =>
          (sourceOrder.current.get(a.id) ?? Infinity) -
          (sourceOrder.current.get(b.id) ?? Infinity)
      )
    )
  const holding = useRef(holdOrder)
  holding.current = holdOrder
  const pendingHot = useRef(new Set<number>())
  const [motion, setMotion] = useState({
    ids: [] as number[],
    version: 0,
    changes: {} as Record<number, number>,
  })
  const reveal = () => {
    if (!pendingHot.current.size) return
    const ids = [...pendingHot.current]
    pendingHot.current.clear()
    setMotion((current) => ({
      ids: [...new Set([...current.ids, ...ids])],
      version: current.version + 1,
      changes: {
        ...current.changes,
        ...Object.fromEntries(ids.map((id) => [id, current.version + 1])),
      },
    }))
  }
  const accept = (incoming: ManagedItem[]) => {
    setHasData(incoming.length > 0)
    const next = order.overlay(switches.overlay(incoming))
    sourceOrder.current = new Map(next.map((item, index) => [item.id, index]))
    setItems((current) => {
      if (kind !== 'collections') return next
      for (const item of next) {
        const previous = current.find((value) => value.id === item.id)
        if (previous && isHot(previous) !== isHot(item))
          pendingHot.current.add(item.id)
      }
      if (!holding.current) return hotFirst(next)
      const order = new Map(current.map((item, index) => [item.id, index]))
      return [...next].sort(
        (a, b) => (order.get(a.id) ?? Infinity) - (order.get(b.id) ?? Infinity)
      )
    })
  }
  useEffect(() => {
    if (!holdOrder && kind === 'collections') {
      setItems((current) => grouped(current))
      reveal()
    }
  }, [holdOrder, kind])
  useEffect(() => {
    if (!holdOrder) reveal()
  }, [items, holdOrder])
  const [selection, setSelection] = useState<Selection>(new Set())
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [loadError, setLoadError] = useState<Error | null>(null)
  const [hasData, setHasData] = useState(false)
  const locked = useRef(false)
  const version = useRef(0)
  const mounted = useRef(true)
  const activeKind = useRef(kind)
  activeKind.current = kind
  const load = useCallback(
    async (initial = false) => {
      const request = ++version.current
      if (initial) setLoading(true)
      try {
        if (debugEmpty) {
          setItems([])
          setError('')
          return
        }
        const data = await contentApi.list(kind, undefined, (cached) => {
          if (!mounted.current || request !== version.current) return
          accept(cached.items)
          setLoading(false)
        })
        if (!mounted.current || request !== version.current) return
        accept(data.items)
        setError('')
        setLoadError(null)
      } catch (cause) {
        if (mounted.current && request === version.current)
          setLoadError(
            cause instanceof Error ? cause : new Error(String(cause))
          )
        if (mounted.current && request === version.current)
          setError(
            tr(
              'admin.useContentList.couldNotReloadTheListAnySavedChangesRemainSavedPlease'
            )
          )
      } finally {
        if (mounted.current && request === version.current) setLoading(false)
      }
    },
    [kind, debugEmpty]
  )
  useEffect(() => {
    mounted.current = true
    pendingHot.current.clear()
    setMotion({ ids: [], version: 0, changes: {} })
    locked.current = false
    setBusy(false)
    setItems([])
    setHasData(false)
    setLoadError(null)
    setSelection(new Set())
    void load(true)
    return () => {
      mounted.current = false
      version.current++
    }
  }, [load])
  const run = async <T>(
    action: () => Promise<T>,
    reconcile?: (items: ManagedItem[], result: T) => ManagedItem[]
  ) => {
    if (locked.current || switches.isSaving() || order.isPending())
      throw new Error(
        tr('admin.useContentList.anotherOperationIsStillInProgress')
      )
    locked.current = true
    version.current++
    setBusy(true)
    try {
      const result = await action()
      if (mounted.current && activeKind.current === kind) {
        if (reconcile) {
          // Refresh below supplies the authoritative order.
          setItems((current) => reconcile(current, result))
        }
        setSelection(new Set())
      }
      if (mounted.current && activeKind.current === kind) await load()
    } finally {
      if (activeKind.current === kind) {
        locked.current = false
        if (mounted.current) setBusy(false)
      }
    }
  }
  const switches = useTableSwitchUpdates({
    scope: kind,
    items,
    setItems,
    load,
    requestVersion: version,
    setLoading,
    blocked: (): boolean => locked.current || order.isPending(),
    transform: (current) =>
      kind === 'collections' && !holding.current ? grouped(current) : current,
    onChange: (id, changes) => {
      if (kind !== 'collections' || !('featured' in changes)) return
      pendingHot.current.add(id)
      if (!holding.current) reveal()
    },
  })
  const changeSwitch = (id: number, changes: Record<string, boolean>) =>
    switches.commit(id, changes as Partial<ManagedItem>, () =>
      contentApi.update(kind, id, changes)
    )
  const changeHot = (id: number, value: boolean) =>
    changeSwitch(id, { featured: value })
  const order = useDebouncedTableOrder({
    scope: kind,
    items,
    setItems,
    requestVersion: version,
    blocked: (): boolean => locked.current || switches.isSaving(),
    write: async (next) => {
      const current = await contentApi.list(kind)
      return contentApi.order(
        kind,
        mergeTableOrder(
          current.items,
          next.map((item) => item.id)
        ).map((item) => item.id)
      )
    },
    load,
    onSaved: (saved) => {
      sourceOrder.current = new Map(
        saved.map((item, index) => [item.id, index])
      )
      setSelection(new Set())
    },
    onRollback: (ids) => {
      sourceOrder.current = new Map(ids.map((id, index) => [id, index]))
    },
  })
  const reorder = (next: ManagedItem[]) =>
    next === items ? Promise.resolve() : order.schedule(next)
  return {
    items,
    motion,
    changeHot,
    changeSwitch,
    trackSwitch: switches.track,
    switchSaving: switches.saving,
    ordering: order.pending,
    selection,
    setSelection,
    loading,
    busy,
    error,
    loadError,
    hasData,
    load,
    run,
    reorder,
  }
}
