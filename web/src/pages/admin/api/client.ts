import { translate as tr, useT } from '../../../i18n/runtime'
import {
  cacheTicket,
  isCurrentTicket,
  readAdminCache,
  writeAdminCache,
  invalidateAdminCache,
} from './cache'
import type { Locale } from '../../../i18n/locales'
import { apiFetch } from './request'
import type { AdminWorkflow } from './workflow'
export type Me = { email: string; must_change_password: boolean }
export type Settings = {
  store_name: string
  has_store_key: boolean
  site_language: Locale
  vn_app_url?: string
}
export type ApiToken = {
  id: number
  name: string
  token_prefix: string
  created_at: string
  last_used_at: string | null
}
export type ApiTokenList = {
  items: ApiToken[]
  // Entry points appear as the server supports them.
  usage: {
    api_base_url: string
    mcp_url?: string
    openapi_url?: string
    docs_ui_url?: string
  }
}
export type CreatedApiToken = ApiToken & { token: string }
export type Category = {
  id: number
  name: string
  icon: string
  visible: boolean
  created_at: string
  template_count: number
  creation_type?: number | null
}
export type Template = {
  creation_type: number | null
  cover_file_url: string
  preview_file_url: string
  id: number
  title: string
  slug: string | null
  description: string
  tags: string[]
  status: 'listed' | 'unlisted'
  duration: number | null
  clips: number | null
  category_id: number | null
  cover_url: string
  preview_url: string
  created_at: string
  workflow?: AdminWorkflow | null
}

export async function adminApi<T>(
  path: string,
  init?: RequestInit,
  options?: {
    onCached?: (data: T) => void
    silent?: boolean
    networkToast?: boolean
    timeoutMs?: number
    queryManaged?: boolean
  }
): Promise<T> {
  const method = (init?.method ?? tr('common.error.client.gET')).toUpperCase()
  const silentList =
    method === 'GET' &&
    /^\/(?:categories|templates|collections(?:\/\d+\/templates)?)(?:\?|$)/.test(
      path
    )
  const ticket = method === 'GET' ? cacheTicket(path) : undefined
  if (ticket && options?.onCached) {
    const cached = await readAdminCache<T>(ticket)
    if (init?.signal?.aborted) throw new DOMException('Aborted', 'AbortError')
    if (cached !== undefined && isCurrentTicket(ticket))
      options.onCached(cached)
  }
  const response = await apiFetch(`/api/admin${path}`, init, {
    ...(path === '/me' ? { silentStatuses: [401] } : {}),
    silent: silentList || options?.silent,
    networkToast: silentList ? false : options?.networkToast,
    timeoutMs: options?.timeoutMs,
  })
  if (
    method !== 'GET' &&
    method !== 'HEAD' &&
    /^\/(categories|templates|collections)(?:[/?]|$)/.test(path)
  )
    await invalidateAdminCache()
  // DELETE and other 204 replies have no body to parse.
  if (method !== 'GET' && method !== 'HEAD' && !options?.queryManaged)
    window.dispatchEvent(
      new CustomEvent('admin-resource-changed', { detail: path })
    )
  if (response.status === 204) return undefined as T
  const data = (await response.json()) as T
  if (ticket && !init?.signal?.aborted) await writeAdminCache(ticket, data)
  return data
}
export function json(method: string, value: unknown): RequestInit {
  return {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(value),
  }
}
export function adminReturn(value: string | null): string {
  return value &&
    /^\/admin\/(?:categories|templates(?:\/[1-9]\d*)?|collections(?:\/[1-9]\d*\/templates)?|banners|settings|account)\/?$/.test(
      value
    )
    ? value
    : '/admin/templates'
}
