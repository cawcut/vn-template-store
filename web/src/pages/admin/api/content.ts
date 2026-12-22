import {
  collectionCoverUrl,
  type Collection,
  type Banner,
} from '../../../api/showcase'
import { adminApi, json } from './client'

export interface AdminCollection extends Collection {
  created_at: string
  keyword: string
  visible: boolean
  cover_file_id: string | null
  banner_file_id: string | null
  listed_count: number
}
export interface AdminBanner extends Banner {
  featured?: never
  target_name: string
  image_file_id: string
  visible: boolean
}
export type ManagedItem = AdminCollection | AdminBanner
export type ContentKind = 'collections' | 'banners'
export const itemName = (item: ManagedItem) =>
  'name' in item ? item.name : item.title
export const itemImage = (item: ManagedItem) =>
  'name' in item ? collectionCoverUrl(item) : item.image_url
export const contentApi = {
  list: <T extends ManagedItem>(
    kind: ContentKind,
    signal?: AbortSignal,
    onCached?: (data: { items: T[] }) => void
  ) => adminApi<{ items: T[] }>(`/${kind}`, { signal }, { onCached }),
  update: (kind: ContentKind, id: number, changes: Record<string, unknown>) =>
    adminApi<ManagedItem>(`/${kind}/${id}`, json('PATCH', changes)),
  batch: (kind: ContentKind, ids: number[], changes: Record<string, boolean>) =>
    adminApi<void>(`/${kind}/bulk`, json('PATCH', { ids, ...changes })),
  remove: (kind: ContentKind, ids: number[]) =>
    adminApi<void>(`/${kind}/bulk-delete`, json('POST', { ids })),
  order: (kind: ContentKind, ids: number[]) =>
    adminApi<{ items: ManagedItem[] }>(`/${kind}/order`, json('PUT', { ids })),
}
