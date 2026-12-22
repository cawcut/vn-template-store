import { CopyUrl } from './CopyUrl'
import { useQueryClient } from '@tanstack/react-query'
import { useSettingsQuery } from '../../query/settingsQueries'
import { useAdminMutation } from '../../query/useAdminMutation'
import { useAdminQueryScope } from '../../query/AdminQueryProvider'
import { queryKeys } from '../../query/queryKeys'
import { QueryFailure } from '../../query/QueryFailure'
import { LoadingSkeleton } from '../../../../components/LoadingSkeleton'
import { translate as tr, useT } from '../../../../i18n/runtime'

import { useState } from 'react'
import { adminApi, json, type Settings } from '../../api/client'
import { SettingsRow, SettingsSection } from '../../components/SettingsForm'
import { Confirm } from '../../../../components/Confirm'
import { ButtonInline } from '../../../../components/ButtonInline'
import { Button as AdminButton } from '../../../../components/Button'
import { showErrorToast } from '../../../../components/Toast/queue'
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
              if (
                !(await Confirm({
                  title: tr('admin.settings.replaceStoreKey'),
                  body: tr(
                    'admin.settings.replaceTheStoreKeyTheCurrentKeyWillStopWorkingImmediately'
                  ),
                  confirmText: tr('common.actions.replace'),
                }))
              )
                return
              void run(async () => {
                await replaceKey.mutateAsync()
              })
            }}
          >
            {tr('admin.settings.generateAndReplaceKey')}
          </ButtonInline>
        </SettingsRow>
        {storeKey && (
          <SettingsRow
            multiline
            label={tr('admin.settings.newStoreKey')}
            description={tr(
              'admin.settings.copyThisKeyNowItIsShownOnlyOnceUpdateThe'
            )}
          >
            <code className="admin-settings-key">{storeKey}</code>

            <AdminButton
              tone="neutral"
              onPress={() => {
                void navigator.clipboard
                  .writeText(storeKey)
                  .catch(showErrorToast)
              }}
            >
              {tr('admin.settings.copyKey')}
            </AdminButton>
          </SettingsRow>
        )}
      </SettingsSection>
    </>
  )
}
