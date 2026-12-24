import { translate as tr, useT } from '../../../i18n/runtime'
import { inlineErrorMessage } from '../../../api/networkError'
import { Button as AdminButton } from '../../../components/Button'
import { useState, type FormEvent } from 'react'
import { Form } from 'react-aria-components'
import { useNavigate } from 'react-router-dom'
import { adminApi, json } from '../api/client'
import { useAuth } from './AuthProvider'
import { PasswordFields, usePasswordForm } from './PasswordFields'
import { AuthScreen } from './AuthComponents'

export function InitialPasswordPage() {
  const tr = useT()

  const { reload } = useAuth()
  const navigate = useNavigate()
  const form = usePasswordForm()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  async function submit(event: FormEvent) {
    event.preventDefault()
    setError('')
    if (!form.valid || busy) return
    setBusy(true)
    try {
      await adminApi(
        '/password',
        json('POST', {
          current_password: form.values.current,
          new_password: form.values.next,
        }),
        { silent: true, networkToast: true }
      )
      await reload()
      navigate('/admin/templates', { replace: true })
    } catch (cause) {
      if (!form.serverError(cause)) setError(inlineErrorMessage(cause))
    } finally {
      setBusy(false)
    }
  }
  return (
    <AuthScreen
      title={tr('admin.initialPasswordPage.changeYourInitialPassword')}
      description=""
      error={error}
    >
      <Form onSubmit={submit}>
        <PasswordFields form={form} busy={busy} />
        <AdminButton
          type="submit"
          isPending={busy}
          isDisabled={busy || !form.valid}
        >
          {tr('admin.initialPasswordPage.changePassword')}{' '}
        </AdminButton>
      </Form>
    </AuthScreen>
  )
}
