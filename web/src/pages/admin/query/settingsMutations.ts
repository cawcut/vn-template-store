import { useQueryClient } from '@tanstack/react-query'
import { adminApi, json, type Settings } from '../api/client'
import type { Presentation } from '../pages/seo/presentationApi'
import { useAdminQueryScope } from './AdminQueryProvider'
import { useAdminMutation } from './useAdminMutation'
import { queryKeys } from './queryKeys'

export function useSaveSettings() {
  const client = useQueryClient(),
    scope = useAdminQueryScope(),
    key = queryKeys.settings.detail(scope)
  return useAdminMutation<Settings, { store_name: string }>({
    key: queryKeys.settings.save(scope),
    resources: [key],
    path: '/settings',
    action: (patch) =>
      adminApi<Settings>('/settings', json('PUT', patch), {
        queryManaged: true,
      }),
    update: (value) => {
      client.setQueryData(key, value)
    },
  })
}
export function useSavePresentation() {
  const client = useQueryClient(),
    scope = useAdminQueryScope(),
    key = queryKeys.presentation.detail(scope)
  return useAdminMutation<Presentation, Partial<Omit<Presentation, 'seo'>>>({
    key: queryKeys.presentation.save(scope),
    resources: [key],
    path: '/presentation',
    action: async (patch) => {
      // Read fresh before the full-resource PUT, preserving fields owned by other forms.
      const latest = await adminApi<Presentation>('/presentation', undefined, {
        timeoutMs: 15000,
      })
      return adminApi<Presentation>(
        '/presentation',
        json('PUT', { ...latest, ...patch }),
        { queryManaged: true }
      )
    },
    update: (value) => {
      client.setQueryData(key, value)
    },
  })
}
