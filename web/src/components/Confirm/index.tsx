import { translate as tr, useT } from '../../i18n/runtime'
import { ErrorToast } from '../Toast/ErrorToast'
import { useRef, useState, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import { AdminModal } from '../../pages/admin/components/AdminModal'
import { Button } from '../Button'

export type ConfirmOptions = {
  title: string
  body: ReactNode
  confirmText?: string
  cancelText?: string
  tone?: 'emphasis' | 'destructive'
  onConfirm?: () => void | Promise<void>
}

/** Resolves true on confirmation, false on Cancel, Escape, or outside click. */
export function Confirm(options: ConfirmOptions): Promise<boolean> {
  return new Promise((resolve) => {
    const host = document.createElement('div')
    host.dataset.appTheme = 'admin'
    document.body.appendChild(host)
    const root = createRoot(host)
    let settled = false
    function finish(result: boolean) {
      if (settled) return
      settled = true
      resolve(result)
      setTimeout(() => {
        root.unmount()
        host.remove()
      }, 0)
    }
    function Confirmation() {
      const tr = useT()

      const [pending, setPending] = useState(false)
      const submitting = useRef(false)
      const [error, setError] = useState('')
      return (
        <div data-app-theme="admin">
          <AdminModal
            title={options.title}
            busy={pending}
            onClose={() => finish(false)}
            onSubmit={async (event) => {
              event.preventDefault()
              if (submitting.current || settled) return
              submitting.current = true
              setPending(true)
              setError('')
              try {
                await options.onConfirm?.()
                finish(true)
              } catch (cause) {
                setError(
                  cause instanceof Error
                    ? cause.message
                    : tr('common.feedback.pleaseTryAgain')
                )
                submitting.current = false
                setPending(false)
              }
            }}
            footer={
              <>
                <Button
                  variant="tertiary"
                  tone="neutral"
                  isDisabled={pending}
                  onPress={() => finish(false)}
                >
                  {options.cancelText ?? tr('common.actions.cancel')}
                </Button>
                <Button
                  isPending={pending}
                  tone={options.tone ?? 'destructive'}
                  type="submit"
                  isDisabled={pending}
                >
                  {options.confirmText ?? tr('common.actions.delete')}
                </Button>
              </>
            }
          >
            <div>{options.body}</div>
            {error && <ErrorToast error={error} />}
          </AdminModal>
        </div>
      )
    }
    root.render(<Confirmation />)
  })
}
