import { translate as tr, useT } from '../../../i18n/runtime'
import './login.css'
import { inlineErrorMessage } from '../../../api/networkError'
import { readRememberedLogin, rememberLogin } from './rememberLogin'
import { TextField } from '../../../components/TextField'
import { InputError } from '../../../components/InputError'
import { Eye, EyeOff } from 'lucide-react'
import { Icon } from '../../../components/Icon'
import { Button as AdminButton } from '../../../components/Button'
import { apiFetch } from '../api/request'
import { useState, type FormEvent } from 'react'
import { Button, Checkbox, Form, Input, Label } from 'react-aria-components'
import { Navigate, useNavigate, useSearchParams } from 'react-router-dom'
import { adminReturn } from '../api/client'
import { useAuth } from './AuthProvider'
import { AuthScreen, Field } from './AuthComponents'

export function LoginPage() {
  const tr = useT()

  const { me, reload } = useAuth()
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const [remembered] = useState(readRememberedLogin)
  const [email, setEmail] = useState(remembered.email)
  const [password, setPassword] = useState('')
  const [rememberMe, setRememberMe] = useState(remembered.rememberMe)
  const [showPassword, setShowPassword] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  if (me)
    return (
      <Navigate
        replace
        to={
          me.must_change_password
            ? '/admin/change-password'
            : adminReturn(params.get('returnTo'))
        }
      />
    )
  async function submit(event: FormEvent) {
    event.preventDefault()
    setBusy(true)
    setError('')
    try {
      await apiFetch(
        '/api/auth/sign-in/email',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email, password, rememberMe }),
          credentials: 'same-origin',
        },
        { silent: true }
      )
      rememberLogin(rememberMe, email)
      setPassword('')
      await reload()
      navigate(adminReturn(params.get('returnTo')), { replace: true })
    } catch (cause) {
      setError(inlineErrorMessage(cause))
    } finally {
      setBusy(false)
    }
  }
  return (
    <AuthScreen title="" description="" error="">
      <Form onSubmit={submit} className="admin-login-form">
        <Field
          label={tr('admin.loginPage.usernameOrEmail')}
          type="email"
          value={email}
          onChange={(value) => {
            setEmail(value)
            setError('')
          }}
          autoComplete="username"
        />
        <TextField
          className="admin-field admin-password-field"
          isInvalid={error ? true : undefined}
          isRequired
          value={password}
          onChange={(value) => {
            setPassword(value)
            setError('')
          }}
        >
          <Label>{tr('common.fields.password')}</Label>
          <span className="admin-password-wrap">
            <Input
              type={showPassword ? 'text' : 'password'}
              autoComplete="current-password"
            />
            <Button
              type="button"
              aria-label={
                showPassword
                  ? tr('admin.loginPage.hidePassword')
                  : tr('admin.loginPage.showPassword')
              }
              onPress={() => setShowPassword((value) => !value)}
            >
              <Icon icon={showPassword ? Eye : EyeOff} />
            </Button>
          </span>
          <InputError
            label={tr('common.fields.password')}
            errorMessage={error || undefined}
          />
        </TextField>
        <Checkbox
          className="admin-login-remember"
          isSelected={rememberMe}
          onChange={(value) => {
            setRememberMe(value)
            rememberLogin(value, value ? readRememberedLogin().email : '')
          }}
          isDisabled={busy}
        >
          <span className="admin-login-checkbox" aria-hidden="true">
            <svg viewBox="0 0 16 16">
              <path d="m3.5 8 3 3 6-6" />
            </svg>
          </span>
          {tr('admin.loginPage.rememberMe')}{' '}
        </Checkbox>
        <AdminButton type="submit" isDisabled={busy} isPending={busy}>
          {busy
            ? tr('admin.loginPage.signingIn')
            : tr('admin.loginPage.signIn')}
        </AdminButton>
      </Form>
    </AuthScreen>
  )
}
