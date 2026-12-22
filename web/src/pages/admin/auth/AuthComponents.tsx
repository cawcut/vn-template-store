import { translate as tr, useT } from '../../../i18n/runtime'
import { ErrorToast } from '../../../components/Toast/ErrorToast'
import { Image } from '../../../components/Image'
import { useLayoutEffect, useRef, type ReactNode } from 'react'
import { Input, Label } from 'react-aria-components'
import { TextField } from '../../../components/TextField'
import { InputError } from '../../../components/InputError'
import vnLogo from '../../../assets/image/vn-logo.png'

function Field({
  label,
  value,
  onChange,
  type = 'text',
  autoComplete,
  required = true,
}: {
  label: string
  value: string
  onChange: (value: string) => void
  type?: string
  autoComplete?: string
  required?: boolean
}) {
  const tr = useT()

  return (
    <TextField
      className="admin-field"
      isRequired={required}
      value={value}
      onChange={onChange}
    >
      <Label>{label}</Label>
      <Input type={type} autoComplete={autoComplete} />
      <InputError
        label={type === 'email' ? tr('common.fields.emailAddress') : label}
      />
    </TextField>
  )
}
export { Field }

export function AuthScreen({
  title,
  description,
  children,
  error,
}: {
  title: string
  description: string
  children: ReactNode
  error: string
}) {
  const tr = useT()

  const screenRef = useRef<HTMLElement>(null)
  const cardRef = useRef<HTMLElement>(null)
  useLayoutEffect(() => {
    // Measure the initial card once; validation content must not change its origin.
    const height = cardRef.current?.getBoundingClientRect().height
    if (height)
      screenRef.current?.style.setProperty(
        '--admin-auth-card-height',
        `${height}px`
      )
  }, [])
  return (
    <main
      ref={screenRef}
      className={`admin-auth-screen${title ? '' : ' admin-login-screen'}`}
    >
      <section ref={cardRef} className="admin-auth-card">
        <div className="admin-auth-brand">
          <Image className="admin-auth-logo" src={vnLogo} alt="" />
          <h1>{tr('admin.authComponents.vNTemplateStore')}</h1>
        </div>
        <div className="admin-auth-content">
          {title && <h2>{title}</h2>}
          {description && <p>{description}</p>}
          {error && <ErrorToast error={error} />}
          {children}
        </div>
      </section>
    </main>
  )
}
