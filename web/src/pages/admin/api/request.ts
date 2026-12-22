import {
  reportAdminNetworkError,
  resetAdminNetworkError,
} from './networkFeedback'
import { translate as tr, useT } from '../../../i18n/runtime'
import { NetworkRequestError } from '../../../api/networkError'
import { showErrorToast } from '../../../components/Toast/queue'
import { adminMarket } from './location'

type RequestOptions = {
  silentStatuses?: number[]
  silent?: boolean
  networkToast?: boolean
  timeoutMs?: number
}
export async function apiFetch(
  url: string,
  init?: RequestInit,
  options: RequestOptions = {}
): Promise<Response> {
  let response: Response
  try {
    const signal = options.timeoutMs
      ? AbortSignal.any([
          ...(init?.signal ? [init.signal] : []),
          AbortSignal.timeout(options.timeoutMs),
        ])
      : init?.signal
    const path = /^\/api\/(?:auth|admin)(?:[/?]|$)/.test(url)
      ? adminMarket() + url
      : url
    response = await fetch(path, { credentials: 'same-origin', ...init, signal })
  } catch (cause) {
    if (cause instanceof Error && cause.name === 'AbortError') throw cause
    const error = new NetworkRequestError()
    error.message = tr('common.error.networkError')
    if (!options.silent || options.networkToast) reportAdminNetworkError()
    throw error
  }
  resetAdminNetworkError()
  if (response.ok) return response
  if (response.status === 401 && url.startsWith('/api/admin'))
    window.dispatchEvent(new Event('admin-session-expired'))
  const data = await response.json().catch(() => ({}))
  const error = Object.assign(
    new Error(
      typeof data.message === 'string' &&
      !/^Route .*not found$/i.test(data.message)
        ? data.message
        : tr('common.error.requestFailed')
    ),
    { status: response.status, code: data.error }
  )
  if (!options.silent && !options.silentStatuses?.includes(response.status))
    showErrorToast(error)
  throw error
}
