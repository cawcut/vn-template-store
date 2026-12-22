import { LoadingDots } from '../../../components/LoadingDots'
import { translate as tr, useT } from '../../../i18n/runtime'
import { useState } from 'react'
import {
  Button,
  Menu,
  MenuItem,
  MenuTrigger,
  Popover,
  Separator,
} from 'react-aria-components'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../auth/AuthProvider'
import { AdminIcon } from '../components/AdminIcon'

export function AdminAccountMenu({ collapsed }: { collapsed: boolean }) {
  const tr = useT()

  const { me, signOut } = useAuth()
  const navigate = useNavigate()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const name =
    me?.email.split('@')[0] || tr('admin.adminAccountMenu.administrator')
  async function logout() {
    setBusy(true)
    setError('')
    try {
      await signOut()
      navigate('/login', { replace: true })
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : tr('admin.adminAccountMenu.couldNotSignOut')
      )
    } finally {
      setBusy(false)
    }
  }
  return (
    <div className="admin-account-footer">
      {error && (
        <p className="admin-account-error" role="alert">
          {error}
        </p>
      )}
      <MenuTrigger>
        <Button
          className="admin-account-trigger"
          aria-label={tr('admin.adminAccountMenu.accountMenuForEmailName', {
            emailName: me?.email ?? name,
          })}
          isDisabled={busy}
          isPending={busy}
        >
          <span className="admin-account-avatar" aria-hidden="true">
            {name.slice(0, 1).toUpperCase()}
          </span>
          {!collapsed && (
            <span className="admin-account-name">
              {busy ? <LoadingDots /> : name}
            </span>
          )}
        </Button>
        <Popover
          className="admin-account-popover"
          placement="top start"
          offset={8}
        >
          <div className="admin-account-summary">
            <span>{me?.email}</span>
            <strong>{name}</strong>
          </div>
          <Menu
            aria-label={tr('admin.adminAccountMenu.account')}
            className="admin-account-menu"
            onAction={(key) => {
              if (key === 'settings') navigate('/admin/account')
              if (key === 'logout') void logout()
            }}
          >
            <MenuItem
              id="settings"
              textValue={tr('admin.adminAccountMenu.accountSettings')}
            >
              <AdminIcon name="account" />
              {tr('admin.adminAccountMenu.accountSettings')}{' '}
            </MenuItem>
            <Separator />
            <MenuItem
              id="logout"
              textValue={tr('admin.adminAccountMenu.signOut')}
            >
              <AdminIcon name="logout" />
              {tr('admin.adminAccountMenu.signOut')}{' '}
            </MenuItem>
          </Menu>
        </Popover>
      </MenuTrigger>
    </div>
  )
}
