import { useEffect, useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { useT } from '../../../i18n/runtime'

/** The URL owns panel visibility; fetched snapshots never reset an active draft. */
export function usePanelRoute<T extends { id: number }>(
  base: string,
  loadItem: (id: number, signal: AbortSignal) => Promise<T>
) {
  const location = useLocation()
  const navigate = useNavigate()
  const tr = useT()
  const suffix = location.pathname.slice(base.length)
  const match = /^\/([^/]+)\/edit\/?$/.exec(suffix)
  const mode =
    suffix === '/add' || suffix === '/add/' ? 'add' : match ? 'edit' : null
  const key = mode === 'edit' ? match![1] : (mode ?? '')
  const loader = useRef(loadItem)
  loader.current = loadItem
  const current = useRef(location.pathname)
  current.current = location.pathname
  const [snapshot, setSnapshot] = useState<{
    key: string
    item?: T
    error?: string
  }>()
  useEffect(() => {
    if (mode !== 'edit') {
      setSnapshot(undefined)
      return
    }
    if (snapshot?.key === key && snapshot.item) return
    const controller = new AbortController()
    void (async () => {
      const id = Number(key)
      if (!/^[1-9]\d*$/.test(key) || !Number.isSafeInteger(id))
        throw new Error(tr('admin.adminApplication.pageNotFound'))
      const item = await loader.current(id, controller.signal)
      if (!controller.signal.aborted && current.current === location.pathname)
        setSnapshot({ key, item })
    })().catch((cause) => {
      if (!controller.signal.aborted && current.current === location.pathname)
        setSnapshot({
          key,
          error:
            cause instanceof Error
              ? cause.message
              : tr('common.error.couldNotLoadPage'),
        })
    })
    return () => controller.abort()
  }, [mode, key])
  const go = (pathname: string) =>
    navigate({ pathname, search: location.search, hash: location.hash })
  return {
    mode,
    key,
    item: mode === 'edit' && snapshot?.key === key ? snapshot.item : undefined,
    error: snapshot?.key === key ? snapshot.error : undefined,
    openAdd: () => {
      if (mode !== 'add') go(`${base}/add`)
    },
    openEdit: (item: T) => {
      if (mode === 'edit' && key === String(item.id)) return
      setSnapshot({ key: String(item.id), item })
      go(`${base}/${item.id}/edit`)
    },
    close: () => {
      // A completed request from a previous editor must not close a newer route.
      if (current.current === location.pathname) go(base)
    },
  }
}
