import { get, set, del, type UseStore } from 'idb-keyval'
import type { QueryStorage } from './persistence'

/** A blocked/denied database must not hold hydration or a successful save open. */
export function createQueryStorage(): QueryStorage {
  let database: Promise<IDBDatabase> | undefined
  function open() {
    return (database ??= new Promise<IDBDatabase>((resolve, reject) => {
      let settled = false
      const fail = () => {
        if (settled) return
        settled = true
        clearTimeout(timer)
        database = undefined
        reject(new Error('Optional query storage is unavailable'))
      }
      const timer = setTimeout(fail, 2000)
      try {
        const request = indexedDB.open('vn-admin-query', 1)
        request.onupgradeneeded = () =>
          request.result.createObjectStore('snapshots')
        request.onblocked = request.onerror = fail
        request.onsuccess = () => {
          if (settled) {
            request.result.close()
            return
          }
          settled = true
          clearTimeout(timer)
          request.result.onversionchange = () => {
            request.result.close()
            database = undefined
          }
          resolve(request.result)
        }
      } catch {
        fail()
      }
    }))
  }
  const store: UseStore = async (mode, callback) => {
    const db = await open()
    const transaction = db.transaction('snapshots', mode)
    const timer = setTimeout(() => {
      try {
        transaction.abort()
      } catch {
        /* Already finished. */
      }
    }, 2000)
    try {
      return await callback(transaction.objectStore('snapshots'))
    } finally {
      clearTimeout(timer)
    }
  }
  let queue: Promise<unknown> = Promise.resolve()
  function serial<T>(operation: () => Promise<T>): Promise<T> {
    const next = queue.then(operation)
    queue = next.catch(() => {})
    return next
  }
  return {
    read: (key) => serial(() => get(key, store)),
    write: (key, value) => serial(() => set(key, value, store)),
    remove: (key) => serial(() => del(key, store)),
  }
}
