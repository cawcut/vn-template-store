import { translate as tr, useT } from '../../i18n/runtime'
import { UNSTABLE_ToastQueue as ToastQueue } from 'react-aria-components'

export type ToastContent = {
  title?: string
  message: string
  variant: 'info' | 'success' | 'warning' | 'error'
}
export const toastQueue = new ToastQueue<ToastContent>({ maxVisibleToasts: 3 })
const recentErrors = new Map<string, number>()
export function showErrorToast(error: unknown) {
  if (error instanceof Error && error.name === 'AbortError') return
  const message =
    error instanceof Error
      ? error.message
      : typeof error === 'string'
        ? error
        : tr('common.error.somethingWentWrongPleaseTryAgain')
  const now = Date.now()
  for (const [key, time] of recentErrors)
    if (now - time >= 3000) recentErrors.delete(key)
  if (recentErrors.has(message)) return
  recentErrors.set(message, now)
  toastQueue.add(
    { title: tr('common.error.requestFailed'), message, variant: 'error' },
    { timeout: 3000 }
  )
}
