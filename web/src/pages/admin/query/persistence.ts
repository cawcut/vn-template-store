import {
  dehydrate,
  hashKey,
  type QueryClient,
  type QueryKey,
} from '@tanstack/react-query'
import type {
  PersistedClient,
  Persister,
} from '@tanstack/react-query-persist-client'
export { createQueryStorage } from './storage'

export const CACHE_MAX_AGE = 60_000
export const CACHE_SCHEMA = 'admin-query-v1'
export interface QueryStorage {
  read(key: string): Promise<PersistedClient | undefined>
  write(key: string, value: PersistedClient): Promise<void>
  remove(key: string): Promise<void>
}
export const matchesKey = (key: QueryKey, prefix: QueryKey) =>
  prefix.every((value, i) => hashKey([value]) === hashKey([key[i]]))
export function persistableKey(key: QueryKey, scope: string) {
  return (
    key.length === 3 &&
    key[0] === 'admin' &&
    key[1] === scope &&
    (key[2] === 'settings' || key[2] === 'presentation')
  )
}
export function createAdminPersistence(
  scope: string,
  client: QueryClient,
  storage: QueryStorage
) {
  const storageKey = `${CACHE_SCHEMA}:${scope}`
  let active = true
  const writes = new Map<string, { key: QueryKey; count: number }>()
  const eligible = (key: QueryKey, updatedAt: number) =>
    active &&
    persistableKey(key, scope) &&
    Date.now() - updatedAt < CACHE_MAX_AGE &&
    updatedAt > 0 &&
    ![...writes.values()].some(({ key: prefix }) => matchesKey(key, prefix))
  const sanitize = (value: PersistedClient): PersistedClient => ({
    ...value,
    clientState: {
      mutations: [],
      queries: value.clientState.queries.filter(
        (query) =>
          query.state.status === 'success' &&
          !query.state.isInvalidated &&
          eligible(query.queryKey, query.state.dataUpdatedAt)
      ),
    },
  })
  const persister: Persister = {
    persistClient: async (value) => {
      if (!active) return
      try {
        await storage.write(storageKey, sanitize(value))
      } catch {
        try {
          await storage.remove(storageKey)
        } catch {
          /* Both stores may be denied; TTL still applies on restoration. */
        }
      }
    },
    restoreClient: async () => {
      try {
        const value = await storage.read(storageKey)
        if (!active || !value) return
        if (
          value.buster !== CACHE_SCHEMA ||
          Date.now() - value.timestamp >= CACHE_MAX_AGE
        ) {
          await storage.remove(storageKey)
          return
        }
        return sanitize(value)
      } catch {
        return
      }
    },
    removeClient: async () => {
      try {
        await storage.remove(storageKey)
      } catch {
        /* Optional storage. */
      }
    },
  }
  async function flush() {
    await persister.persistClient({
      timestamp: Date.now(),
      buster: CACHE_SCHEMA,
      clientState: dehydrate(client, {
        shouldDehydrateMutation: () => false,
        shouldDehydrateQuery: (query) =>
          query.state.status === 'success' &&
          !query.state.isInvalidated &&
          eligible(query.queryKey, query.state.dataUpdatedAt),
      }),
    })
  }
  return {
    persister,
    flush,
    isActive: () => active,
    shouldPersist: (key: QueryKey, updatedAt: number) =>
      eligible(key, updatedAt),
    async startWrite(keys: QueryKey[]) {
      for (const key of keys) {
        const hash = hashKey(key)
        writes.set(hash, { key, count: (writes.get(hash)?.count ?? 0) + 1 })
      }
      await Promise.all(
        keys.map((queryKey) => client.cancelQueries({ queryKey }))
      )
      await flush()
    },
    async finishWrite(keys: QueryKey[]) {
      for (const key of keys) {
        const hash = hashKey(key),
          entry = writes.get(hash)
        if (entry && entry.count > 1) entry.count--
        else writes.delete(hash)
      }
      await flush()
    },
    async clear() {
      active = false
      writes.clear()
      await persister.removeClient()
    },
  }
}
export type AdminPersistence = ReturnType<typeof createAdminPersistence>
