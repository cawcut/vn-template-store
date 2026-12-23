import {
  queryOptions,
  useQuery,
  useQueryClient,
  type QueryKey,
  type UseQueryOptions,
} from '@tanstack/react-query'
import { useRef } from 'react'
import {
  adminApi,
  type Settings,
  type ApiTokenList,
  type Me,
} from '../api/client'
import type { Presentation } from '../pages/seo/presentationApi'
import { CACHE_MAX_AGE } from './persistence'
import { queryKeys } from './queryKeys'
import { useAdminQueryScope } from './AdminQueryProvider'

export type SoftwareUpdate = {
  deployment_type:
    | 'aws_cloudformation'
    | 'docker_compose'
    | 'docker'
    | 'unknown'
  update_action: 'in_app' | 'aws_console' | 'manual' | 'unavailable'
  current_version: string
  status: 'unavailable' | 'up_to_date' | 'available'
  release: { version: string; notes: string; minimum_version: string } | null
  in_app_upgrade: boolean
  upgrade_url: string | null
}
const get = <T>(path: string, signal: AbortSignal, silent = false) =>
  adminApi<T>(
    path,
    { signal },
    { silent, networkToast: true, timeoutMs: 15_000 }
  )
export const adminQueries = {
  settings: (scope: string) =>
    queryOptions({
      queryKey: queryKeys.settings.detail(scope),
      queryFn: ({ signal }) => get<Settings>('/settings', signal),
    }),
  presentation: (scope: string) =>
    queryOptions({
      queryKey: queryKeys.presentation.detail(scope),
      queryFn: ({ signal }) => get<Presentation>('/presentation', signal),
    }),
  apiTokens: (scope: string) =>
    queryOptions({
      queryKey: queryKeys.apiTokens.list(scope),
      queryFn: ({ signal }) => get<ApiTokenList>('/api-tokens', signal),
    }),
  uploadLimits: (scope: string) =>
    queryOptions({
      queryKey: queryKeys.uploadLimits.detail(scope),
      queryFn: ({ signal }) =>
        get<{ max_upload_bytes: number }>('/uploads/limits', signal),
    }),
  softwareUpdate: (scope: string) =>
    queryOptions({
      queryKey: queryKeys.softwareUpdate.detail(scope),
      queryFn: ({ signal }) =>
        get<SoftwareUpdate>('/software-update', signal, true),
      refetchInterval: 10 * 60_000,
    }),
  me: () =>
    queryOptions({
      queryKey: queryKeys.account.session(),
      queryFn: ({ signal }) => get<Me | null>('/me', signal),
    }),
}
/** Cached data is a preview; each observer mount still revalidates with the server. */
function useAdminQuery<T, K extends QueryKey>(
  options: UseQueryOptions<T, Error, T, K>
) {
  const client = useQueryClient()
  const visit = useRef(Date.now())
  const query = useQuery(options)
  const visible = query.dataUpdatedAt >= visit.current - CACHE_MAX_AGE
  return {
    ...query,
    data: visible ? query.data : undefined,
    reload: async () => {
      await client.invalidateQueries({
        queryKey: options.queryKey,
        exact: true,
      })
    },
  }
}
export function useSettingsQuery() {
  return useAdminQuery(adminQueries.settings(useAdminQueryScope()))
}
export function usePresentationQuery() {
  return useAdminQuery(adminQueries.presentation(useAdminQueryScope()))
}
export function useApiTokensQuery() {
  return useAdminQuery(adminQueries.apiTokens(useAdminQueryScope()))
}
export function useSoftwareUpdateQuery() {
  return useAdminQuery(adminQueries.softwareUpdate(useAdminQueryScope()))
}
export function useAccountQuery() {
  return useAdminQuery(adminQueries.me())
}

export function useSettingsUploadLimits() {
  const query = useAdminQuery(adminQueries.uploadLimits(useAdminQueryScope()))
  return {
    maxBytes: query.data?.max_upload_bytes ?? null,
    failed: query.isError,
  }
}
