import '../settings/settings-shell.css'
import { useAccountQuery } from '../../query/settingsQueries'
import { useAdminMutation } from '../../query/useAdminMutation'
import { queryKeys } from '../../query/queryKeys'
import { QueryFailure } from '../../query/QueryFailure'
import { LoadingSkeleton } from '../../../../components/LoadingSkeleton'
import { translate as tr, useT } from '../../../../i18n/runtime'
import { ErrorToast } from '../../../../components/Toast/ErrorToast'
import { inlineErrorMessage } from '../../../../api/networkError'
import { Button as AdminButton } from '../../../../components/Button'
import { useState, useRef, type FormEvent } from 'react'
import { ButtonInline } from '../../../../components/ButtonInline'
import { AdminModal } from '../../components/AdminModal'
import { PasswordFields, usePasswordForm } from '../../auth/PasswordFields'
import { toastQueue } from '../../../../components/Toast/queue'
import { adminApi, json } from '../../api/client'
import { useAdminQueryScope } from '../../query/AdminQueryProvider'
import {
  SettingsField,
  SettingsSection,
  SettingsRow,
} from '../../components/SettingsForm'

export function AccountPage() {
  const tr = useT()

  const scope = useAdminQueryScope()
  const profile = useAccountQuery()
  const me = profile.data
  const credentials = useRef<{
    current_password: string
    new_password: string
  } | null>(null)
  const changePassword = useAdminMutation<void>({
    key: queryKeys.account.password(scope),
    resources: [queryKeys.account.session()],
    path: '/password',
    action: async () => {
      const input = credentials.current
      if (!input) return
      try {
        await adminApi('/password', json('POST', input), {
          queryManaged: true,
          silent: true,
          networkToast: true,
        })
      } finally {
        credentials.current = null
      }
    },
  })
  const form = usePasswordForm()
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  function close() {
    setOpen(false)
    form.reset()
    setError('')
  }
  async function submit(event: FormEvent) {
    event.preventDefault()
    if (!form.valid || busy) return
    setError('')
    setBusy(true)
    try {
      credentials.current = {
        current_password: form.values.current,
        new_password: form.values.next,
      }
      await changePassword.mutateAsync()
      close()
      toastQueue.add(
        { message: tr('admin.passwordForm.success'), variant: 'success' },
        { timeout: 3000 }
      )
    } catch (cause) {
      if (!form.serverError(cause)) setError(inlineErrorMessage(cause))
    } finally {
      setBusy(false)
    }
  }
  if (!me && profile.error)
    return (
      <QueryFailure
        error={profile.error}
        onRetry={() => void profile.refetch()}
      />
    )
  if (!me) return <LoadingSkeleton layout="form" rows={2} />
  return (
    <div className="settings-shell">
      <div className="settings-content">
        <div className="admin-settings-page">
          <h1>{tr('admin.accountPage.account')}</h1>
          <SettingsSection title={tr('admin.accountPage.profile')}>
            <SettingsField
              label={tr('admin.accountPage.emailAddress')}
              value={me?.email ?? ''}
              isReadOnly
            />
          </SettingsSection>
          <SettingsSection title={tr('admin.accountPage.security')}>
            <SettingsRow label={tr('common.fields.password')}>
              <ButtonInline onPress={() => setOpen(true)}>
                {tr('admin.passwordForm.changePassword')}
              </ButtonInline>
            </SettingsRow>
          </SettingsSection>
          {open && (
            <AdminModal
              stableTop
              title={tr('admin.passwordForm.changePassword')}
              busy={busy}
              onClose={close}
              onSubmit={submit}
              footer={
                <>
                  <AdminButton
                    variant="tertiary"
                    tone="neutral"
                    isDisabled={busy}
                    onPress={close}
                  >
                    {tr('common.actions.cancel')}
                  </AdminButton>
                  <AdminButton
                    type="submit"
                    isPending={busy}
                    isDisabled={busy || !form.valid}
                  >
                    {tr('admin.passwordForm.changePassword')}
                  </AdminButton>
                </>
              }
            >
              {error && <ErrorToast error={error} />}
              <PasswordFields form={form} busy={busy} />
            </AdminModal>
          )}
        </div>
      </div>
    </div>
  )
}
