import './vn-app-settings.css'
import { CopyUrl } from './CopyUrl'
import { useQueryClient } from '@tanstack/react-query'
import { useSettingsQuery } from '../../query/settingsQueries'
import { useAdminMutation } from '../../query/useAdminMutation'
import { useAdminQueryScope } from '../../query/AdminQueryProvider'
import { queryKeys } from '../../query/queryKeys'
import { QueryFailure } from '../../query/QueryFailure'
import { LoadingSkeleton } from '../../../../components/LoadingSkeleton'
import { translate as tr, useT } from '../../../../i18n/runtime'

import { useRef, useState } from 'react'
import { AdminModal } from '../../components/AdminModal'
import { adminApi, json, type Settings } from '../../api/client'
import { SettingsRow, SettingsSection } from '../../components/SettingsForm'
import { Confirm } from '../../../../components/Confirm'
import { ButtonInline } from '../../../../components/ButtonInline'
import { Button as AdminButton } from '../../../../components/Button'
import { ErrorToast } from '../../../../components/Toast/ErrorToast'
export function VnAppSettings() {
  const tr = useT()

  const query = useSettingsQuery()
  const settings = query.data
  const client = useQueryClient(),
    scope = useAdminQueryScope()
  const replaceKey = useAdminMutation<void>({
    key: queryKeys.storeKey.replace(scope),
    resources: [queryKeys.settings.detail(scope)],
    path: '/store-key',
    action: async () => {
      const result = await adminApi<{ store_key: string }>(
        '/store-key',
        json('POST', {}),
        { queryManaged: true }
      )
      setStoreKey(result.store_key)
    },
    update: () => {
      client.setQueryData<Settings>(
        queryKeys.settings.detail(scope),
        (previous) => previous && { ...previous, has_store_key: true }
      )
    },
  })
  const [storeKey, setStoreKey] = useState('')
  const actionLock = useRef(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  async function run(action: () => Promise<void>) {
    if (busy) return
    setBusy(true)
    setError('')
    try {
      await action()
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : tr('common.error.requestFailed')
      )
    } finally {
      setBusy(false)
    }
  }
  if (!settings && query.error)
    return (
      <QueryFailure error={query.error} onRetry={() => void query.refetch()} />
    )
  return (
    <>
      <ErrorToast error={error} />
      <SettingsSection title={tr('admin.settings.vNAppConnection')}>
        <SettingsRow
          label={tr('admin.settings.hostAddress')}
          description={tr(
            'admin.settings.useThisAddressToConnectTheVNAppToYourStore'
          )}
        >
          <CopyUrl
            value={settings?.vn_app_url ?? window.location.origin}
            label={tr('admin.settings.hostAddress')}
          />
        </SettingsRow>
        <SettingsRow
          multiline
          label={tr('admin.settings.storeKey')}
          description={tr(
            'admin.settings.replacingTheKeyDisconnectsAppsUsingTheCurrentKey'
          )}
        >
          <div className="admin-settings-value">
            {settings ? (
              settings.has_store_key ? (
                tr('admin.settings.configured')
              ) : (
                tr('admin.settings.notConfigured')
              )
            ) : (
              <LoadingSkeleton />
            )}
          </div>
          <ButtonInline
            isPending={busy}
            isDisabled={busy || !settings}
            onPress={async () => {
              if (actionLock.current || !settings) return
              actionLock.current = true
              try {
                if (
                  settings.has_store_key &&
                  !(await Confirm({
                    title: tr('admin.settings.replaceStoreKey'),
                    body: tr(
                      'admin.settings.replaceTheStoreKeyTheCurrentKeyWillStopWorkingImmediately'
                    ),
                    confirmText: tr('common.actions.replace'),
                  }))
                )
                  return
                await run(() => replaceKey.mutateAsync())
              } finally {
                actionLock.current = false
              }
            }}
          >
            {tr(
              settings?.has_store_key
                ? 'admin.settings.replaceKey'
                : 'admin.settings.createKey'
            )}
          </ButtonInline>
        </SettingsRow>
      </SettingsSection>
      {storeKey && (
        <AdminModal
          title={tr('admin.settings.storeKeyCreated')}
          className="vn-store-key-created-modal"
          onClose={() => setStoreKey('')}
          onSubmit={(event) => {
            event.preventDefault()
            setStoreKey('')
          }}
          footer={
            <AdminButton type="submit">{tr('common.actions.done')}</AdminButton>
          }
        >
          <div className="vn-store-key-created">
            <p>{tr('admin.settings.storeKeyCreatedDescription')}</p>
            <CopyUrl value={storeKey} label={tr('admin.settings.copyKey')} />
          </div>
        </AdminModal>
      )}
    </>
  )
}
