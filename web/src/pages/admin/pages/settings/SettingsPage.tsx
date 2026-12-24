import { translate as tr, useT } from '../../../../i18n/runtime'

import { useEffect, useLayoutEffect, useRef, useCallback } from 'react'
import { Link } from 'react-aria-components'
import {
  Navigate,
  useBeforeUnload,
  useBlocker,
  useParams,
} from 'react-router-dom'
import { Store, Download, Smartphone, Code, Image } from 'lucide-react'
import { Confirm } from '../../../../components/Confirm'
import { SettingsDirtyContext, SettingsPageContent } from './SettingsFormState'
import {
  lastSettingsKey,
  lastSettingsSection,
  settingsSections,
} from './settingsModel'
import { GeneralSettings } from './GeneralSettings'
import { VnAppSettings } from './VnAppSettings'
import { ApiAccessSection } from './ApiAccessSection'
import { SoftwareUpdatesSection } from './SoftwareUpdatesSection'
import { MediaOptimizationSettings } from './MediaOptimizationSettings'
import './settings-shell.css'
const icons = {
  store: Store,
  download: Download,
  media: Image,

  app: Smartphone,
  code: Code,
}

export function SettingsPage() {
  const tr = useT()

  const { section } = useParams()
  const current = settingsSections().find((item) => item.id === section)
  const dirty = useRef(false)
  const reportDirty = useCallback((value: boolean) => {
    dirty.current = value
  }, [])
  const prompting = useRef(false)
  const blocker = useBlocker(
    ({ currentLocation, nextLocation }) =>
      dirty.current && currentLocation.pathname !== nextLocation.pathname
  )
  useBeforeUnload((event) => {
    if (dirty.current) {
      event.preventDefault()
      event.returnValue = ''
    }
  })
  useEffect(() => {
    if (blocker.state !== 'blocked' || prompting.current) return
    prompting.current = true
    void Confirm({
      title: tr('admin.settings.discardChanges'),
      body: tr('admin.settings.yourUnsavedChangesWillBeLost'),
      confirmText: tr('common.actions.discardChanges'),
      cancelText: tr('common.actions.keepEditing'),
    }).then((discard) => {
      prompting.current = false
      if (discard) blocker.proceed?.()
      else blocker.reset?.()
    })
  }, [blocker])
  useLayoutEffect(() => {
    if (current) {
      try {
        sessionStorage.setItem(lastSettingsKey, current.id)
      } catch {
        /* Storage is optional. */
      }
    }
  }, [current?.id])
  if (['seo', 'tags', 'publishing'].includes(section ?? ''))
    return <Navigate to="/admin/settings/general" replace />
  if (!current)
    return <Navigate to={'/admin/settings/' + lastSettingsSection()} replace />
  return (
    <div className="settings-shell">
      <nav
        className="settings-navigation"
        aria-label={tr('admin.settings.settingsSections')}
      >
        {Array.from(new Set(settingsSections().map((item) => item.group))).map(
          (group) => (
            <section key={group} aria-label={group}>
              <h2>{group}</h2>
              {settingsSections()
                .filter((item) => item.group === group)
                .map((item) => {
                  const Icon = icons[item.icon]
                  return (
                    <Link
                      key={item.id}
                      href={'/admin/settings/' + item.id}
                      routerOptions={{ replace: true }}
                      onKeyDown={(event) => {
                        if (event.key === ' ') {
                          event.preventDefault()
                          event.currentTarget.click()
                        }
                      }}
                      aria-current={item.id === section ? 'page' : undefined}
                      className="settings-navigation-item"
                    >
                      <Icon aria-hidden="true" />
                      <span>{item.label}</span>
                    </Link>
                  )
                })}
            </section>
          )
        )}
      </nav>
      <SettingsDirtyContext.Provider value={reportDirty}>
        <div className="settings-content" key={current.id}>
          <SettingsPageContent title={current.label}>
            {current.id === 'general' && <GeneralSettings />}
            {current.id === 'media-optimization' && <MediaOptimizationSettings />}
            {current.id === 'software-updates' && <SoftwareUpdatesSection />}

            {current.id === 'vn-app' && <VnAppSettings />}
            {current.id === 'api' && <ApiAccessSection />}
          </SettingsPageContent>
        </div>
      </SettingsDirtyContext.Provider>
    </div>
  )
}
