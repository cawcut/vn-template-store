import { translate as tr, useT } from '../i18n/runtime'
import axios from 'axios'
import { showErrorToast } from '../components/Toast/queue'

export const NETWORK_ERROR_MESSAGE = tr(
  'common.error.networkErrorPleaseTryAgainLater'
)
export const SHOWCASE_REQUEST_TIMEOUT_MS = 10_000

export type ShowcaseLoadFailure = 'offline' | 'error'

export function showcaseLoadFailure(error: unknown): ShowcaseLoadFailure {
  return error instanceof NetworkRequestError ||
    (axios.isAxiosError(error) && error.code === 'ERR_NETWORK')
    ? 'offline'
    : 'error'
}

export function isNetworkError(error: unknown) {
  return (
    error instanceof NetworkRequestError ||
    (axios.isAxiosError(error) && !error.response && !axios.isCancel(error))
  )
}

export class NetworkRequestError extends Error {
  constructor() {
    super(NETWORK_ERROR_MESSAGE)
    this.name = 'NetworkRequestError'
  }
}

export function inlineErrorMessage(error: unknown): string {
  if (isNetworkError(error)) return ''
  return error instanceof Error ? error.message : String(error)
}

export function notifyNetworkError() {
  showErrorToast(NETWORK_ERROR_MESSAGE)
}
