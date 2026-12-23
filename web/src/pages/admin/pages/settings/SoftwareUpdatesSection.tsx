import { useSoftwareUpdateQuery } from '../../query/settingsQueries'
import { QueryFailure } from '../../query/QueryFailure'
import { LoadingSkeleton } from '../../../../components/LoadingSkeleton'
import { useEffect, useState } from 'react'
import { Link } from 'react-aria-components'
import { useT } from '../../../../i18n/runtime'
import { Button } from '../../../../components/Button'
import { ButtonInline } from '../../../../components/ButtonInline'
import { apiFetch } from '../../api/request'
import { AdminModal } from '../../components/AdminModal'
import { SettingsRow, SettingsSection } from '../../components/SettingsForm'
import { LocalPackageUpdate } from './LocalPackageUpdate'
import { useAwsUpgrade } from './useAwsUpgrade'
import './software-updates.css'

const progressMessages = {
  queued: 'admin.settings.awsUpgradeQueued',
  running: 'admin.settings.awsUpgradeRunning',
  succeeded: 'admin.settings.awsUpgradeSucceeded',
  failed: 'admin.settings.awsUpgradeFailed',
} as const

export function SoftwareUpdatesSection() {
  const tr = useT()
  const query = useSoftwareUpdateQuery()
  const update = query.data
  const checkFailed = query.isError
  const [notesOpen, setNotesOpen] = useState(false)
  const { execution, reconnecting, busy, start } = useAwsUpgrade()
  const upgradedVersion =
    execution?.status === 'succeeded' ? execution.target_version : null

  useEffect(() => {
    if (upgradedVersion) void query.refetch()
  }, [upgradedVersion])

  if (!update && query.error)
    return (
      <QueryFailure error={query.error} onRetry={() => void query.refetch()} />
    )
  if (!update) return <LoadingSkeleton layout="form" rows={2} />
  const release = update?.release
  const upgradeStatus =
    execution &&
    (reconnecting
      ? 'admin.settings.awsUpgradeReconnecting'
      : execution.phase === 'stack' && execution.status === 'running'
        ? 'admin.settings.awsUpgradeStack'
        : progressMessages[execution.status])

  return (
    <SettingsSection title={tr('admin.settings.softwareUpdates')} hideHeading>
      <SettingsRow label={tr('admin.settings.currentVersion')}>
        <span className="admin-settings-value">
          {update?.current_version ?? '—'}
        </span>
        <div role="status" className="admin-settings-description">
          {checkFailed || update?.status === 'unavailable'
            ? tr('admin.settings.updateCheckUnavailable')
            : release
              ? tr('admin.settings.updateAvailable', {
                  version: release.version,
                })
              : update?.status === 'up_to_date'
                ? tr('admin.settings.upToDate')
                : tr('admin.settings.checkingForUpdates')}
        </div>
        {release && (
          <div className="admin-software-update-actions">
            <ButtonInline onPress={() => setNotesOpen(true)}>
              {tr('admin.settings.viewReleaseNotes')}
            </ButtonInline>
            {update.in_app_upgrade ? (
              <Button
                tone="neutral"
                isDisabled={busy}
                onPress={() => void start(release.version)}
              >
                {tr('admin.settings.upgradeOnAWS')}
              </Button>
            ) : (
              update.upgrade_url && (
                <Link
                  className="ui-button"
                  href={update.upgrade_url}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  {tr('admin.settings.upgradeOnAWS')}
                </Link>
              )
            )}
          </div>
        )}
      </SettingsRow>
      <LocalPackageUpdate onUpdated={query.refetch} />
      {execution && upgradeStatus && (
        <SettingsRow label={tr('admin.settings.awsUpgradeStatus')}>
          <div className="admin-software-upgrade-progress">
            <div role="status" className="admin-settings-description">
              {tr(upgradeStatus)}
            </div>
            {(execution.status === 'queued' ||
              execution.status === 'running') && (
              <div
                className="admin-software-upgrade-bar"
                role="progressbar"
                aria-label={tr('admin.settings.awsUpgradeStatus')}
              >
                <div className="admin-software-upgrade-bar-fill" />
              </div>
            )}
          </div>
        </SettingsRow>
      )}
      {notesOpen && release && (
        <AdminModal
          title={tr('admin.settings.releaseNotesTitle', {
            version: release.version,
          })}
          size="medium"
          onClose={() => setNotesOpen(false)}
          onSubmit={(event) => event.preventDefault()}
          footer={
            <Button tone="neutral" onPress={() => setNotesOpen(false)}>
              {tr('admin.settings.closeReleaseNotes')}
            </Button>
          }
        >
          <div className="admin-software-update-notes">{release.notes}</div>
        </AdminModal>
      )}
    </SettingsSection>
  )
}
