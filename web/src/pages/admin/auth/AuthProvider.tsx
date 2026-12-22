import { useQuery, useQueryClient } from '@tanstack/react-query'
import {
  AdminQueryScope,
  useAdminQueryRuntime,
} from '../query/AdminQueryProvider'
import { adminQueries } from '../query/settingsQueries'
import { adminQueryScope, queryKeys } from '../query/queryKeys'
import { broadcastAdminChange } from '../query/useAdminMutation'
import { QueryFailure } from '../query/QueryFailure'
import { resetAdminNetworkError } from '../api/networkFeedback'
import { translate as tr, useT } from '../../../i18n/runtime'
import { setAdminCacheScope, clearAdminCacheSession } from '../api/cache'
import { LoaderBar } from '../../../components/LoaderBar'
import { apiFetch } from '../api/request'
import { adminMarket } from '../api/location'
import {
  createContext,
  useContext,
  useEffect,
  useRef,
  useLayoutEffect,
  type ReactNode,
} from 'react'
import { Navigate, useLocation } from 'react-router-dom'
import { adminApi, type Me } from '../api/client'
import '../styles/admin.css'
import '../styles/admin-inputs.css'

type AuthState = {
  me: Me | null
  reload: () => Promise<void>
  signOut: () => Promise<void>
}
const AuthContext = createContext<AuthState | null>(null)
export function useAuth() {
  const tr = useT()

  const value = useContext(AuthContext)
  if (!value) throw new Error(tr('admin.authProvider.adminAuthIsUnavailable'))
  return value
}

export function AdminProvider({ children }: { children: ReactNode }) {
  const tr = useT()
  const location = useLocation()
  const client = useQueryClient()
  const runtime = useAdminQueryRuntime()
  const query = useQuery(adminQueries.me())
  const me = query.data ?? null
  const market = adminMarket()
  const scope = me ? adminQueryScope(me.email, window.location.origin + market) : ''
  const previous = useRef('')
  useLayoutEffect(() => {
    if (previous.current && previous.current !== scope)
      void runtime.clear(previous.current)
    previous.current = scope
    setAdminCacheScope(me?.email, market)
  }, [scope, runtime, me?.email, market])
  async function reload() {
    resetAdminNetworkError()
    await client.fetchQuery(adminQueries.me())
  }
  useEffect(() => {
    const expired = () => {
      const oldScope = previous.current
      previous.current = ''
      if (oldScope) void runtime.clear(oldScope)
      void client.cancelQueries({ queryKey: queryKeys.account.session() })
      client.setQueryData(queryKeys.account.session(), null)
      void clearAdminCacheSession()
    }
    window.addEventListener('admin-session-expired', expired)
    return () => window.removeEventListener('admin-session-expired', expired)
  }, [client, runtime])
  async function signOut() {
    await apiFetch('/api/auth/sign-out', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{}',
      credentials: 'same-origin',
    })
    await client.cancelQueries({ queryKey: queryKeys.account.session() })
    if (scope) {
      broadcastAdminChange(scope, '', 'logout')
      await runtime.clear(scope)
    }
    await clearAdminCacheSession()
    client.setQueryData(queryKeys.account.session(), null)
  }
  if (query.isPending) return <LoaderBar isLoading />
  if (
    !me &&
    query.isError &&
    (query.error as { status?: number }).status !== 401 &&
    location.pathname !== '/login'
  )
    return (
      <QueryFailure error={query.error} onRetry={() => void query.refetch()} />
    )
  const content = (
    <AuthContext.Provider value={{ me, reload, signOut }}>
      {children}
    </AuthContext.Provider>
  )
  return scope ? (
    <AdminQueryScope key={scope} scope={scope}>
      {content}
    </AdminQueryScope>
  ) : (
    content
  )
}

export function AdminGuard({ children }: { children: ReactNode }) {
  const { me } = useAuth()
  const location = useLocation()
  if (!me)
    return (
      <Navigate
        replace
        to={`/login?returnTo=${encodeURIComponent(location.pathname)}`}
      />
    )
  if (me.must_change_password && location.pathname !== '/admin/change-password')
    return <Navigate replace to="/admin/change-password" />
  if (
    !me.must_change_password &&
    location.pathname === '/admin/change-password'
  )
    return <Navigate replace to="/admin/templates" />
  return children
}
