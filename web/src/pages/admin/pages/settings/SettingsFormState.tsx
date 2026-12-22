import { translate as tr, useT } from '../../../../i18n/runtime'

import {
  createContext,
  useContext,
  useLayoutEffect,
  type ReactNode,
} from 'react'
import { Button } from '../../../../components/Button'
export const SettingsDirtyContext = createContext<(dirty: boolean) => void>(
  () => {}
)
export function useSettingsDirty(dirty: boolean) {
  const report = useContext(SettingsDirtyContext)
  useLayoutEffect(() => {
    report(dirty)
    return () => report(false)
  }, [dirty, report])
}
export function SettingsFormFooter({
  dirty,
  busy,
  onCancel,
  saveDisabled = false,
}: {
  dirty: boolean
  busy: boolean
  onCancel: () => void
  saveDisabled?: boolean
}) {
  const tr = useT()

  useSettingsDirty(dirty)
  if (!dirty) return null
  return (
    <footer
      className="settings-form-footer"
      role="group"
      aria-label={tr('admin.settings.unsavedChanges')}
    >
      <Button type="submit" isDisabled={busy || saveDisabled} isPending={busy}>
        {tr('common.actions.saveChanges')}
      </Button>
      <Button
        variant="tertiary"
        tone="neutral"
        isDisabled={busy}
        onPress={onCancel}
      >
        {tr('common.actions.cancel')}
      </Button>
    </footer>
  )
}
export function SettingsPageContent({
  title,
  children,
}: {
  title: string
  children: ReactNode
}) {
  return (
    <div className="admin-settings-page">
      <h1>{title}</h1>
      {children}
    </div>
  )
}
