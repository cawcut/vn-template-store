import { adminApi, json } from '../../api/client'
import type { CollectionTemplate } from './useCollectionTemplates'

export async function orderCollectionTemplates(
  collectionId: number,
  orderedPageIds: number[]
) {
  const items = await fetchCollectionTemplateOrder(collectionId)
  const ids = new Set(items.map((item) => item.id))
  const requested = orderedPageIds.filter((id) => ids.has(id))
  const reordered = new Set(requested)
  let index = 0
  // Reorder this page inside the full dataset, preserving other pages and new members.
  const manualIds = items.map((item) =>
    reordered.has(item.id) ? requested[index++] : item.id
  )
  await adminApi(
    `/collections/${collectionId}/sort`,
    json('PUT', { template_ids: manualIds })
  )
}

async function fetchCollectionTemplateOrder(collectionId: number) {
  const items: CollectionTemplate[] = []
  for (let page = 1; ; page++) {
    const data = await adminApi<{ items: CollectionTemplate[]; total: number }>(
      `/collections/${collectionId}/templates?page=${page}&page_size=100`
    )
    items.push(...data.items)
    if (!data.items.length || items.length >= data.total) break
  }
  return items
}
