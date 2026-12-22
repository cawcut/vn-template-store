import type { QueryClient } from '@tanstack/react-query'
import { queryKeys } from './queryKeys'
import type { AdminPersistence } from './persistence'

/** Shared resource relationships for new queries and legacy adminApi writers. */
export function affectedQueryKeys(scope: string, path: string) {
  if (/^\/presentation(?:[/?]|$)/.test(path))
    return [queryKeys.presentation.detail(scope)]
  if (/^\/(settings|store-key)(?:[/?]|$)/.test(path))
    return [queryKeys.settings.detail(scope)]
  if (/^\/api-tokens(?:[/?]|$)/.test(path))
    return [queryKeys.apiTokens.list(scope)]
  return []
}
export async function reconcileExternalChange(
  client: QueryClient,
  controller: AdminPersistence,
  scope: string,
  path: string
) {
  const keys = affectedQueryKeys(scope, path)
  if (!keys.length) return
  await controller.startWrite(keys)
  try {
    await Promise.all(
      keys.map((queryKey) => client.invalidateQueries({ queryKey }))
    )
  } finally {
    await controller.finishWrite(keys)
  }
}
export function openAdminQueryChannel() {
  try {
    return typeof BroadcastChannel === 'undefined'
      ? null
      : new BroadcastChannel('vn-admin-query-events')
  } catch {
    return null
  }
}
