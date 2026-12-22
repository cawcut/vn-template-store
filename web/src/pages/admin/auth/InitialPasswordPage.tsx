import { translate as tr, useT } from '../../../i18n/runtime'
import { inlineErrorMessage } from '../../../api/networkError'
import { Button as AdminButton } from '../../../components/Button'
import { useState, type FormEvent } from 'react'
import { Form } from 'react-aria-components'
import { useNavigate } from 'react-router-dom'
import { adminApi, json } from '../api/client'
import { useAuth } from './AuthProvider'
import { AuthScreen, Field } from './AuthComponents'

export function InitialPasswordPage() {
  const tr = useT()

  const { reload } = useAuth()
  const navigate = useNavigate()
  const [current, setCurrent] = useState('')
  const [next, setNext] = useState('')
  const [confirm, setConfirm] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  async function submit(event: FormEvent) {
    event.preventDefault()
    setError('')
    if (next !== confirm) {
      setError(tr('admin.initialPasswordPage.theNewPasswordsDoNotMatch'))
      return
    }
    setBusy(true)
    try {
      await adminApi(
        '/password',
        json('POST', { current_password: current, new_password: next })
      )
      await reload()
      navigate('/admin/templates', { replace: true })
    } catch (cause) {
      setError(inlineErrorMessage(cause))
    } finally {
      setBusy(false)
    }
  }
  return (
    <AuthScreen
      title={tr('admin.initialPasswordPage.changeYourInitialPassword')}
      description={tr(
        'admin.initialPasswordPage.chooseANewPasswordWithAtLeast8Characters'
      )}
      error={error}
    >
      <Form onSubmit={submit}>
        <Field
          label={tr('admin.initialPasswordPage.currentPassword')}
          type="password"
          value={current}
          onChange={setCurrent}
          autoComplete="current-password"
        />
        <Field
          label={tr('admin.initialPasswordPage.newPassword')}
          type="password"
          value={next}
          onChange={setNext}
          autoComplete="new-password"
        />
        <Field
          label={tr('admin.initialPasswordPage.confirmNewPassword')}
          type="password"
          value={confirm}
          onChange={setConfirm}
          autoComplete="new-password"
        />
        <AdminButton
          type="submit"
          isPending={busy}
          isDisabled={busy || next.length < 8}
        >
          {tr('admin.initialPasswordPage.changePassword')}{' '}
        </AdminButton>
      </Form>
    </AuthScreen>
  )
}
