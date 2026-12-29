import { useSoftwareUpdateQuery } from '../../query/settingsQueries'
import { QueryFailure } from '../../query/QueryFailure'
import { LoadingSkeleton } from '../../../../components/LoadingSkeleton'
import { useEffect, useRef, useState } from 'react'
import Markdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import { Link } from 'react-aria-components'
import { useT } from '../../../../i18n/runtime'
import { Button } from '../../../../components/Button'
import { ButtonInline } from '../../../../components/ButtonInline'
import { AdminModal } from '../../components/AdminModal'
import { SettingsRow, SettingsSection } from '../../components/SettingsForm'
import { LocalPackageUpdate } from './LocalPackageUpdate'
import { useAwsUpgrade } from './useAwsUpgrade'
import './software-updates.css'

function compareVersions(left: string, right: string) {
  const a = left.split('.').map(Number)
  const b = right.split('.').map(Number)
  for (let index = 0; index < 3; index++) {
    const difference = (a[index] ?? 0) - (b[index] ?? 0)
    if (difference) return difference
  }
  return 0
}

export function SoftwareUpdatesSection() {
  const tr = useT()
  const query = useSoftwareUpdateQuery()
  const update = query.data
  const checkFailed = query.isError
  const [notesOpen, setNotesOpen] = useState(false)
  const { execution, busy, start } = useAwsUpgrade()
  const refreshedExecution = useRef<string | null>(null)
  const { refetch } = query
  useEffect(() => {
    if (
      execution?.status !== 'succeeded' ||
      refreshedExecution.current === execution.execution_id
    )
      return
    refreshedExecution.current = execution.execution_id
    void refetch()
  }, [execution?.status, execution?.execution_id, refetch])
  if (!update && query.error)
    return (
      <QueryFailure error={query.error} onRetry={() => void query.refetch()} />
    )
  if (!update) return <LoadingSkeleton layout="form" rows={2} />
  const release = update?.release
  const aws = update.deployment_type === 'aws_cloudformation'
  const docker =
    update.deployment_type === 'docker_compose' ||
    update.deployment_type === 'docker'
  const active = aws && busy
  const succeeded = aws && execution?.status === 'succeeded'
  const completed =
    succeeded &&
    (!release ||
      compareVersions(release.version, execution.target_version) <= 0)
  const currentVersion =
    succeeded &&
    compareVersions(update.current_version, execution.target_version) < 0
      ? execution.target_version
      : update.current_version
  const failed =
    aws &&
    execution?.status === 'failed' &&
    execution.target_version === release?.version
  const runUpgrade = (version: string) => {
    void start(version).catch(() => {})
  }

  return (
    <SettingsSection title={tr('admin.settings.softwareUpdates')} hideHeading>
      <SettingsRow label={tr('admin.settings.currentVersion')}>
        <span className="admin-settings-value">{currentVersion ?? '—'}</span>
      </SettingsRow>
      <SettingsRow label={tr('admin.settings.updateStatus')}>
        <div role="status" className="admin-software-update-status">
          <div
            className="admin-software-update-actions"
            data-failed={failed || undefined}
          >
            {active ? (
              <div className="admin-software-upgrade-progress">
                <div
                  className="admin-software-upgrade-spinner"
                  role="progressbar"
                  aria-label={tr('admin.settings.upgradingVersion', {
                    version:
                      execution?.target_version ?? release?.version ?? '',
                  })}
                />
                <span>
                  {tr('admin.settings.upgradingVersion', {
                    version:
                      execution?.target_version ?? release?.version ?? '',
                  })}
                </span>
              </div>
            ) : completed ? (
              <span>{tr('admin.settings.upToDate')}</span>
            ) : failed ? (
              <>
                {tr('admin.settings.upgradeFailedVersion', {
                  version: execution.target_version,
                })}
                <ButtonInline
                  onPress={() => runUpgrade(execution.target_version)}
                >
                  {tr('common.actions.retry')}
                </ButtonInline>
              </>
            ) : (
              <>
                <span>
                  {checkFailed || update.status === 'unavailable'
                    ? tr('admin.settings.updateCheckUnavailable')
                    : release
                      ? tr('admin.settings.updateAvailable', {
                          version: release.version,
                        })
                      : tr('admin.settings.upToDate')}
                </span>
                {release &&
                  aws &&
                  (update.in_app_upgrade ? (
                    <ButtonInline onPress={() => runUpgrade(release.version)}>
                      {tr('admin.settings.upgrade')}
                    </ButtonInline>
                  ) : (
                    update.upgrade_url && (
                      <ButtonInline
                        href={update.upgrade_url}
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        {tr('admin.settings.upgrade')}
                      </ButtonInline>
                    )
                  ))}
                {release && !aws && (
                  <ButtonInline onPress={() => setNotesOpen(true)}>
                    {tr('admin.settings.viewReleaseNotes')}
                  </ButtonInline>
                )}
              </>
            )}
          </div>
          {release && aws && !active && !failed && !completed && (
            <ButtonInline onPress={() => setNotesOpen(true)}>
              {tr('admin.settings.viewReleaseNotes')}
            </ButtonInline>
          )}
        </div>
      </SettingsRow>
      <SettingsRow label={tr('admin.settings.updateMethod')}>
        <div className="admin-software-update-actions">
          <span className="admin-settings-value">
            {aws
              ? 'AWS CloudFormation'
              : docker
                ? update.deployment_type === 'docker'
                  ? 'Docker'
                  : 'Docker Compose'
                : '-'}
          </span>
          {docker && (
            <ButtonInline
              href="https://github.com/cawcut/vn-template-store/blob/main/docs/deploy-docker.md#upgrade-the-store"
              target="_blank"
              rel="noopener noreferrer"
            >
              {tr('admin.settings.viewDockerUpdateGuide')}
            </ButtonInline>
          )}
        </div>
      </SettingsRow>
      <LocalPackageUpdate onUpdated={query.refetch} />
      {notesOpen && release && (
        <AdminModal
          title={tr('admin.settings.releaseNotesTitle', {
            version: release.version,
          })}
          size="medium"
          onClose={() => setNotesOpen(false)}
          onSubmit={(event) => event.preventDefault()}
          footer={
            <Button tone="emphasis" onPress={() => setNotesOpen(false)}>
              {tr('admin.settings.closeReleaseNotes')}
            </Button>
          }
        >
          <div className="admin-software-update-notes">
            <Markdown
              remarkPlugins={[remarkGfm]}
              skipHtml
              components={{
                a: ({ href, children }) => (
                  <Link href={href} target="_blank" rel="noopener noreferrer">
                    {children}
                  </Link>
                ),
              }}
            >
              {release.notes}
            </Markdown>
          </div>
        </AdminModal>
      )}
    </SettingsSection>
  )
}
