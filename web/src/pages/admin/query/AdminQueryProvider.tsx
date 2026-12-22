import { reconcileExternalChange, openAdminQueryChannel } from './invalidation'
import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react'
import { QueryClientProvider, useQueryClient } from '@tanstack/react-query'
import { PersistQueryClientProvider } from '@tanstack/react-query-persist-client'
import { createAdminQueryClient } from './client'
import {
  CACHE_MAX_AGE,
  CACHE_SCHEMA,
  createAdminPersistence,
  createQueryStorage,
  type AdminPersistence,
} from './persistence'
import { queryKeys } from './queryKeys'
import { reportAdminNetworkError } from '../api/networkFeedback'

const RuntimeContext = createContext<ReturnType<typeof createRuntime> | null>(
  null
)
const ScopeContext = createContext('')
function createRuntime() {
  const client = createAdminQueryClient()
  const storage = createQueryStorage()
  const controllers = new Map<string, AdminPersistence>()
  return {
    client,
    persistence(scope: string) {
      let current = controllers.get(scope)
      if (!current) {
        current = createAdminPersistence(scope, client, storage)
        controllers.set(scope, current)
      }
      return current
    },
    async clear(scope: string) {
      const controller = controllers.get(scope)
      controllers.delete(scope)
      const clearing = controller?.clear()
      await client.cancelQueries({ queryKey: queryKeys.scope(scope) })
      client.removeQueries({ queryKey: queryKeys.scope(scope) })
      await clearing
    },
  }
}
export function useAdminQueryRuntime() {
  const value = useContext(RuntimeContext)
  if (!value) throw new Error('Admin query provider is unavailable')
  return value
}
export const useAdminQueryScope = () => useContext(ScopeContext)
export function AdminQueryProvider({ children }: { children: ReactNode }) {
  const [runtime] = useState(createRuntime)
  useEffect(() => {
    const offline = () => reportAdminNetworkError()
    window.addEventListener('offline', offline)
    return () => window.removeEventListener('offline', offline)
  }, [])
  return (
    <RuntimeContext.Provider value={runtime}>
      <QueryClientProvider client={runtime.client}>
        {children}
      </QueryClientProvider>
    </RuntimeContext.Provider>
  )
}
export function AdminQueryScope({
  scope,
  children,
}: {
  scope: string
  children: ReactNode
}) {
  const runtime = useAdminQueryRuntime()
  const client = useQueryClient()
  const controller = useMemo(() => runtime.persistence(scope), [runtime, scope])
  const persistOptions = useMemo(
    () => ({
      persister: controller.persister,
      buster: CACHE_SCHEMA,
      maxAge: CACHE_MAX_AGE,
      dehydrateOptions: {
        shouldDehydrateMutation: () => false,
        shouldDehydrateQuery: (query: import('@tanstack/react-query').Query) =>
          query.state.status === 'success' &&
          !query.state.isInvalidated &&
          controller.shouldPersist(query.queryKey, query.state.dataUpdatedAt),
      },
    }),
    [controller]
  )
  useEffect(() => {
    const change = (event: Event) => {
      const path = (event as CustomEvent<string>).detail
      if (typeof path === 'string')
        void reconcileExternalChange(client, controller, scope, path)
    }
    window.addEventListener('admin-resource-changed', change)
    const channel = openAdminQueryChannel()
    if (channel)
      channel.onmessage = (event) => {
        if (event.data?.scope !== scope) return
        if (event.data.type === 'logout') {
          window.dispatchEvent(new Event('admin-session-expired'))
          return
        }
        if (typeof event.data.path === 'string')
          change(
            new CustomEvent('admin-resource-changed', {
              detail: event.data.path,
            })
          )
      }
    return () => {
      window.removeEventListener('admin-resource-changed', change)
      channel?.close()
    }
  }, [scope, client, controller])
  return (
    <ScopeContext.Provider value={scope}>
      <PersistQueryClientProvider
        client={client}
        persistOptions={persistOptions}
      >
        {children}
      </PersistQueryClientProvider>
    </ScopeContext.Provider>
  )
}
