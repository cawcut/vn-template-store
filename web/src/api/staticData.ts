import {
  explicitLocaleFromPath,
  localizedPath,
  stripLocalePrefix,
  stripMarketPrefix,
  type Locale,
} from '../i18n/locales'
import { storefrontRequestPath } from './showcase'
import { translate as tr, useT } from '../i18n/runtime'
/** A published page snapshot. It contains public fields only. */
export interface StaticData {
  version: string
  notFound?: boolean
  unavailable?: boolean
  locale?: Locale
  meta?: {
    path: string
    title: string
    description: string
    image: string
    canonical: string
    indexable: boolean
  }
  resources: Record<string, unknown>
  list?: {
    key: string
    page: number
    items: import('./showcase').Template[]
    total: number
    hasMore: boolean
  }
  detail?: import('./showcase').TemplateDetail
}
let current: StaticData | undefined =
  typeof document === 'undefined'
    ? undefined
    : (() => {
        const node = document.getElementById('showcase-data')
        try {
          return node
            ? (JSON.parse(node.textContent || '') as StaticData)
            : undefined
        } catch {
          return undefined
        }
      })()
export const staticData = () => current
export function installStaticData(data?: StaticData) {
  current = data
}
export function staticResource<T>(path: string): T | undefined {
  const direct = current?.resources[path]
  if (direct !== undefined) return direct as T
  const catalog = current?.resources.collections as
    | { items: { id: number; name: string; slug?: string }[] }
    | undefined
  if (path.startsWith('collections/by-name?')) {
    const name = new URLSearchParams(path.split('?')[1]).get('name')
    return catalog?.items.find(
      (item) => item.slug === name || item.name === name
    ) as T | undefined
  }
  if (/^collections\/\d+$/.test(path))
    return catalog?.items.find(
      (item) => item.id === Number(path.split('/')[1])
    ) as T | undefined
  return undefined
}

let expired = false
export const staticVersionExpired = () => expired
const snapshots = new Map<string, Promise<StaticData>>()
export async function publishedPage(
  path: string,
  signal?: AbortSignal
): Promise<StaticData> {
  if (typeof window !== 'undefined') {
    const explicitLocale = explicitLocaleFromPath(
      stripMarketPrefix(window.location.pathname)
    )
    const route = stripMarketPrefix(path)
    path = explicitLocale
      ? localizedPath(route, explicitLocale)
      : stripLocalePrefix(route)
  }
  if (current?.meta?.path === path) return current
  const key = `${current?.version}:${path}`
  let promise = snapshots.get(key)
  if (!promise) {
    // A shared fetch is not cancelled by one consumer; callers still discard stale results.
    promise = fetch(
      storefrontRequestPath('/showcase-data?') +
        new URLSearchParams({ path, version: current?.version ?? '' })
    )
      .then(async (response) => {
        if (response.status === 409) expired = true
        if (!response.ok)
          throw Object.assign(
            new Error(
              response.status === 409
                ? tr('common.feedback.theStoreWasUpdatedRefreshThisPage')
                : tr('common.error.couldNotLoadPage')
            ),
            { status: response.status }
          )
        return response.json() as Promise<StaticData>
      })
      .catch((error) => {
        snapshots.delete(key)
        throw error
      })
    snapshots.set(key, promise)
    while (snapshots.size > 24) snapshots.delete(snapshots.keys().next().value!)
  }
  const result = await promise
  if (signal?.aborted) throw new DOMException('Aborted', 'AbortError')
  return result
}
