import { translate as tr, useT } from '../../../../i18n/runtime'
import { useEffect, useRef, useState } from 'react'
import { adminApi, json, type Template } from '../../api/client'
import type { AdminCollection } from '../../api/content'

export type CollectionTemplate = Template & { sorted: boolean }

async function fetchCollectionTemplates(id: string, signal?: AbortSignal) {
  const collections = await adminApi<{ items: AdminCollection[] }>(
    '/collections',
    { signal }
  )
  const collection = collections.items.find((item) => item.id === Number(id))
  if (!collection)
    throw new Error(tr('admin.useCollectionTemplates.collectionNotFound'))
  const items: CollectionTemplate[] = []
  for (let page = 1; ; page++) {
    const data = await adminApi<{ items: CollectionTemplate[]; total: number }>(
      `/collections/${id}/templates?page=${page}&page_size=100`,
      { signal }
    )
    items.push(...data.items)
    if (!data.items.length || items.length >= data.total) break
  }
  return { collection, items }
}

export function useCollectionTemplates(id: string | undefined) {
  const tr = useT()

  const [items, setItems] = useState<CollectionTemplate[]>([])
  const [collection, setCollection] = useState<AdminCollection>()
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [retry, setRetry] = useState(0)
  const locked = useRef(false)
  const active = useRef<AbortController | null>(null)
  useEffect(() => {
    const controller = new AbortController()
    active.current = controller
    locked.current = false
    setBusy(false)
    setLoading(true)
    setError('')
    setCollection(undefined)
    setItems([])
    void fetchCollectionTemplates(id ?? '', controller.signal)
      .then((data) => {
        if (!controller.signal.aborted) {
          setItems(data.items)
          setCollection(data.collection)
        }
      })
      .catch((cause) => {
        if (!controller.signal.aborted)
          setError(cause instanceof Error ? cause.message : String(cause))
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false)
      })
    return () => controller.abort()
  }, [id, retry])
  async function save(
    next: CollectionTemplate[],
    manualIds = next.map((item) => item.id)
  ) {
    if (locked.current || loading || !id) return false
    locked.current = true
    const controller = active.current!
    const previous = items
    setBusy(true)
    setError('')
    setItems(
      next.map((item) => ({ ...item, sorted: manualIds.includes(item.id) }))
    )
    try {
      await adminApi(
        `/collections/${id}/sort`,
        json('PUT', { template_ids: manualIds })
      )
    } catch (cause) {
      if (!controller.signal.aborted) {
        setItems(previous)
        setError(cause instanceof Error ? cause.message : String(cause))
        setBusy(false)
        locked.current = false
      }
      return false
    }
    try {
      const data = await fetchCollectionTemplates(id, controller.signal)
      if (!controller.signal.aborted) {
        setItems(data.items)
        setCollection(data.collection)
      }
    } catch {
      if (!controller.signal.aborted)
        setError(
          tr(
            'admin.useCollectionTemplates.theOrderWasSavedButTheListCouldNotBeRefreshed'
          )
        )
    } finally {
      if (!controller.signal.aborted) {
        locked.current = false
        setBusy(false)
      }
    }
    return !controller.signal.aborted
  }
  return {
    items,
    collection,
    loading,
    busy,
    error,
    save,
    reload: () => setRetry((value) => value + 1),
  }
}
