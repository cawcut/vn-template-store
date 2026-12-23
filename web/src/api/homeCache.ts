import { showcasePagePath } from '../../../src/showcase-routes'
import {
  marketPrefix,
  stripLocalePrefix,
  stripMarketPrefix,
} from '../i18n/locales'
import { encodeTopicSegment } from '../../../src/showcase-routes'
import { staticData, staticResource, publishedPage } from './staticData'
import { networkDebug } from './networkDebug'
import axios, { type AxiosRequestConfig } from 'axios'
import { publicApi } from './showcase'

const STORE = 'resources'
const resources = new Map<string, unknown>()
function remember(key: string, value: unknown) {
  resources.delete(key)
  resources.set(key, value)
  while (resources.size > 64) resources.delete(resources.keys().next().value!)
}
export function getCachedHomeResource<T>(key: string): T | undefined {
  return networkDebug(key).bypassCache
    ? undefined
    : (resources.get(key) as T | undefined)
}

let database: Promise<IDBDatabase | undefined> | undefined
function openDatabase() {
  return (database ??= new Promise<IDBDatabase | undefined>((resolve) => {
    try {
      const market = marketPrefix(window.location.pathname)
      const request = indexedDB.open('vn-store-home' + market, 1)
      request.onupgradeneeded = () => request.result.createObjectStore(STORE)
      request.onsuccess = () => {
        request.result.onversionchange = () => {
          request.result.close()
          database = undefined
        }
        resolve(request.result)
      }
      request.onerror = request.onblocked = () => resolve(undefined)
    } catch {
      resolve(undefined)
    }
  }))
}

async function read<T>(key: string): Promise<T | undefined> {
  try {
    const db = await openDatabase()
    if (!db) return undefined
    return await new Promise<T | undefined>((resolve) => {
      const request = db.transaction(STORE).objectStore(STORE).get(key)
      request.onsuccess = () => {
        if (request.result !== undefined) remember(key, request.result)
        resolve(request.result as T | undefined)
      }
      request.onerror = () => resolve(undefined)
    })
  } catch {
    return undefined
  }
}
async function write(key: string, value: unknown) {
  remember(key, value)
  try {
    const db = await openDatabase()
    if (!db) return
    await new Promise<void>((resolve) => {
      const transaction = db.transaction(STORE, 'readwrite')
      transaction.objectStore(STORE).put(value, key)
      transaction.oncomplete =
        transaction.onerror =
        transaction.onabort =
          () => resolve()
    })
  } catch {
    // Browser storage is optional; requests continue when it is unavailable.
  }
}

// Callers opt in for shared store metadata, homepage resources, and the default first page.
export async function getHomeResource<T>(
  path: string,
  config: AxiosRequestConfig,
  cacheKey?: string,
  onCached?: (value: T) => void,
  { refreshPublished = false } = {}
): Promise<T> {
  const published = staticData()
  if (
    published &&
    !refreshPublished &&
    !networkDebug(path).bypassCache &&
    !config.skipShowcaseDebug
  ) {
    const metadata = staticResource<T>(path)
    if (metadata !== undefined) return metadata
    if (path.startsWith('collections/by-name?')) {
      const name = new URLSearchParams(path.split('?')[1]).get('name')
      if (name) {
        const page = await publishedPage(
          '/collection/' + encodeTopicSegment(name),
          config.signal as AbortSignal
        )
        const collection = page.resources[path]
        if (collection !== undefined) return collection as T
      }
    }
    if (path === 'templates' || path === 'templates/search') {
      const query = new URLSearchParams(config.params)
      if (!query.get('q')) {
        let base =
          stripLocalePrefix(
            stripMarketPrefix(window.location.pathname)
          ).replace(/\/page\/[^/]+$/, '') || '/'
        if (base.includes('/template/')) base = '/'
        if (query.get('collection_id')) {
          const catalog = staticResource<{
            items: { id: number; name: string; slug?: string }[]
          }>('collections')
          const collection = catalog?.items.find(
            (item) => String(item.id) === query.get('collection_id')
          )
          if (collection)
            base =
              '/collection/' +
              encodeURIComponent(collection.slug ?? collection.name)
        }
        if (query.get('tag'))
          base =
            '/tag/' + encodeTopicSegment(query.get('tag')!.replace(/^#+/, ''))
        if (query.get('category_id')) {
          const categories = staticResource<{
            items: { id: number; slug: string }[]
          }>('categories')
          const category = categories?.items.find(
            (item) => String(item.id) === query.get('category_id')
          )
          if (category) base = '/category/' + encodeURIComponent(category.slug)
        }
        const page = Number(query.get('page') || 1)
        const url = showcasePagePath(base, page)
        const snapshot = await publishedPage(url, config.signal as AbortSignal)
        const list = snapshot.list!
        return {
          items: list.items,
          total: list.total,
          page: list.page,
          page_size: 24,
        } as T
      }
    }
  }
  const cached =
    cacheKey && !config.skipShowcaseDebug && !networkDebug(path).bypassCache
      ? (getCachedHomeResource<T>(cacheKey) ?? (await read<T>(cacheKey)))
      : undefined
  if (config.signal?.aborted) throw new DOMException('Aborted', 'AbortError')
  if (cached !== undefined) onCached?.(cached)
  try {
    const { data } = await publicApi.get<T>(path, {
      ...config,
      silentNetworkError: config.silentNetworkError || cached !== undefined,
    })
    if (cacheKey && !config.signal?.aborted) await write(cacheKey, data)
    return data
  } catch (error) {
    if (
      axios.isAxiosError(error) &&
      error.response?.status === 404 &&
      !config.signal?.aborted
    ) {
      const params = new URLSearchParams(config.params)
      if (
        (path === 'templates' || path === 'templates/search') &&
        params.has('collection_id')
      )
        return {
          items: [],
          total: 0,
          page: Number(params.get('page') || 1),
          page_size: 24,
        } as T
      if (
        path.startsWith('collections/by-name?') ||
        /^collections\/\d+$/.test(path)
      ) {
        const route =
          stripLocalePrefix(
            stripMarketPrefix(window.location.pathname)
          ).replace(/\/page\/[^/]+$/, '') || '/'
        if (route.startsWith('/collection/')) {
          const snapshot = await publishedPage(
            route,
            config.signal as AbortSignal
          )
          const metadata = snapshot.resources[path]
          if (metadata !== undefined) return metadata as T
        }
      }
    }
    if (cached !== undefined && !config.signal?.aborted) return cached
    throw error
  }
}
