const STORE = 'responses'
const TTL = 5 * 60 * 1000
const MAX_RECORDS = 200
let database: Promise<IDBDatabase | undefined> | undefined
let owner: string | undefined
let revision = 0
export type CacheTicket = { owner: string; revision: number; key: string }
type Entry = { data: unknown; savedAt: number }

function openDatabase() {
  return (database ??= new Promise<IDBDatabase | undefined>((resolve) => {
    try {
      const request = indexedDB.open('vn-store-admin', 1)
      request.onupgradeneeded = () =>
        request.result
          .createObjectStore(STORE)
          .createIndex('savedAt', 'savedAt')
      request.onsuccess = () => {
        request.result.onversionchange = () => {
          request.result.close()
          database = undefined
        }
        resolve(request.result)
      }
      request.onerror = request.onblocked = () => {
        database = undefined
        resolve(undefined)
      }
    } catch {
      resolve(undefined)
    }
  }))
}
export function setAdminCacheScope(email?: string, market = '') {
  const normalized = email?.trim().toLowerCase()
  const next = normalized ? (market ? `${market}|${normalized}` : normalized) : undefined
  if (next !== owner) {
    owner = next
    revision++
  }
}
export function cacheTicket(path: string): CacheTicket | undefined {
  if (!owner || !/^\/(categories|templates|collections)(?:[/?]|$)/.test(path))
    return
  const url = new URL(path, 'https://cache.invalid')
  url.searchParams.sort()
  return { owner, revision, key: `${owner}\u0000${url.pathname}${url.search}` }
}
export function isCurrentTicket(ticket: CacheTicket) {
  return ticket.owner === owner && ticket.revision === revision
}
export async function readAdminCache<T>(
  ticket: CacheTicket
): Promise<T | undefined> {
  try {
    const db = await openDatabase()
    if (!db || !isCurrentTicket(ticket)) return
    const entry = await new Promise<Entry | undefined>((resolve) => {
      const transaction = db.transaction(STORE)
      const request = transaction.objectStore(STORE).get(ticket.key)
      request.onsuccess = () => resolve(request.result as Entry | undefined)
      request.onerror = transaction.onabort = () => resolve(undefined)
    })
    if (entry && Date.now() - entry.savedAt < TTL && isCurrentTicket(ticket))
      return entry.data as T
  } catch {
    /* Storage failure never blocks network access. */
  }
}
export async function writeAdminCache(ticket: CacheTicket, data: unknown) {
  try {
    const db = await openDatabase()
    if (!db || !isCurrentTicket(ticket)) return
    await new Promise<void>((resolve) => {
      const transaction = db.transaction(STORE, 'readwrite')
      const store = transaction.objectStore(STORE)
      store.put({ data, savedAt: Date.now() } satisfies Entry, ticket.key)
      const count = store.count()
      count.onsuccess = () => {
        let excess = count.result - MAX_RECORDS
        if (excess <= 0) return
        store.index('savedAt').openCursor().onsuccess = (event) => {
          const cursor = (event.target as IDBRequest<IDBCursorWithValue | null>)
            .result
          if (cursor && excess-- > 0) {
            cursor.delete()
            cursor.continue()
          }
        }
      }
      transaction.oncomplete =
        transaction.onerror =
        transaction.onabort =
          () => resolve()
    })
  } catch {
    /* Storage is optional. */
  }
}
export async function invalidateAdminCache() {
  const previous = owner
  revision++ // Reject reads/writes that were already in flight before the mutation.
  if (!previous) return
  try {
    const db = await openDatabase()
    if (!db) return
    await new Promise<void>((resolve) => {
      const transaction = db.transaction(STORE, 'readwrite')
      const prefix = `${previous}\u0000`
      transaction
        .objectStore(STORE)
        .delete(IDBKeyRange.bound(prefix, `${prefix}\uffff`))
      transaction.oncomplete =
        transaction.onerror =
        transaction.onabort =
          () => resolve()
    })
  } catch {
    /* A denied cache must not fail a successful mutation. */
  }
}
export async function clearAdminCacheSession() {
  const clearing = invalidateAdminCache()
  setAdminCacheScope()
  await clearing
}
