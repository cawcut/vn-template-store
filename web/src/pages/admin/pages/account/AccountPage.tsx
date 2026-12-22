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
import { Form } from 'react-aria-components'
import { adminApi, json } from '../../api/client'
import { useAdminQueryScope } from '../../query/AdminQueryProvider'
import { SettingsField, SettingsSection } from '../../components/SettingsForm'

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
        await adminApi('/password', json('POST', input), { queryManaged: true })
      } finally {
        credentials.current = null
      }
    },
  })
  const [current, setCurrent] = useState('')
  const [next, setNext] = useState('')
  const [confirm, setConfirm] = useState('')
  const [busy, setBusy] = useState(false)

  const [error, setError] = useState('')
  const hasChanges = !!(current || next || confirm)
  async function submit(event: FormEvent) {
    event.preventDefault()
    if (!hasChanges || busy) return
    setError('')

    if (next !== confirm) {
      setError(tr('admin.accountPage.theNewPasswordsDoNotMatch'))
      return
    }
    setBusy(true)
    try {
      credentials.current = { current_password: current, new_password: next }
      await changePassword.mutateAsync()
      setCurrent('')
      setNext('')
      setConfirm('')
    } catch (cause) {
      setError(inlineErrorMessage(cause))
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
  if (!me) return <LoadingSkeleton layout="form" rows={4} />
  return (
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
        {error && <ErrorToast error={error} />}
        <Form onSubmit={submit}>
          <SettingsField
            label={tr('admin.accountPage.currentPassword')}
            type="password"
            value={current}
            onChange={setCurrent}
            autoComplete="current-password"
            isRequired
            isDisabled={busy}
          />
          <SettingsField
            label={tr('admin.accountPage.newPassword')}
            type="password"
            value={next}
            onChange={setNext}
            autoComplete="new-password"
            isRequired
            isDisabled={busy}
            description={tr('admin.accountPage.useAtLeast8Characters')}
          />
          <SettingsField
            label={tr('admin.accountPage.confirmPassword')}
            type="password"
            value={confirm}
            onChange={setConfirm}
            autoComplete="new-password"
            isRequired
            isDisabled={busy}
          />
          {hasChanges && (
            <div className="admin-settings-actions">
              <AdminButton
                type="submit"
                isPending={busy}
                isDisabled={busy || !current || next.length < 8 || !confirm}
              >
                {tr('admin.accountPage.updatePassword')}
              </AdminButton>
            </div>
          )}
        </Form>
      </SettingsSection>
    </div>
  )
}
