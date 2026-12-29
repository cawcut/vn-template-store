import { useEffect, useState } from 'react'
import { useT } from '../../../../i18n/runtime'
import { Button } from '../../../../components/Button'
import { adminApi } from '../../api/client'
import { SettingsRow } from '../../components/SettingsForm'

type Job = {
  id: string
  status: 'checking' | 'ready' | 'queued' | 'running' | 'succeeded' | 'failed'
  version?: string
  commit?: string
  platform?: string
  message?: string
}
type State = { enabled: boolean; job: Job | null }

const labels: Record<Exclude<Job['status'], 'succeeded'>, string> = {
  checking: 'Checking update package…',
  ready: 'Package ready to install.',
  queued: 'Update queued…',
  running: 'Installing update…',
  failed: 'Update failed.',
}

export function LocalPackageUpdate({ onUpdated }: { onUpdated: () => void }) {
  const tr = useT()
  const [state, setState] = useState<State | null>(null)
  const [file, setFile] = useState<File | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const job = state?.job
  const working =
    job?.status === 'checking' ||
    job?.status === 'queued' ||
    job?.status === 'running'

  useEffect(() => {
    const controller = new AbortController()
    let timer: ReturnType<typeof setTimeout>
    const poll = async () => {
      try {
        const next = await adminApi<State>(
          '/qa-update',
          { signal: controller.signal },
          { silent: true, timeoutMs: 5000 }
        )
        if (!controller.signal.aborted) setState(next)
      } catch {
        // The app is briefly unreachable while the Docker host swaps containers.
      }
      if (!controller.signal.aborted)
        timer = setTimeout(poll, working ? 2000 : 8000)
    }
    void poll()
    return () => {
      controller.abort()
      clearTimeout(timer)
    }
  }, [working])

  const installed = job?.status === 'succeeded' ? job.id : undefined
  useEffect(() => {
    if (installed) onUpdated()
  }, [installed]) // Only refresh once for each completed update.

  if (!state?.enabled && !job) return null

  async function submit(apply: boolean) {
    setBusy(true)
    setError('')
    try {
      const data = new FormData()
      if (file) data.append('package', file)
      const next = await adminApi<Job>(
        apply ? '/qa-update/apply' : '/qa-update',
        apply
          ? {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ id: job?.id }),
            }
          : { method: 'POST', body: data },
        { silent: true }
      )
      setState({ enabled: true, job: next })
      setFile(null)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'The request failed.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <SettingsRow label="Local Update Package">
      {state?.enabled ? (
        <div className="admin-software-update-actions">
          <input
            key={job?.id}
            type="file"
            aria-label="Local update ZIP"
            accept=".zip,application/zip"
            disabled={busy || working}
            onChange={(event) =>
              setFile(event.currentTarget.files?.[0] ?? null)
            }
          />
          <Button
            tone="neutral"
            isDisabled={!file || busy || working}
            onPress={() => void submit(false)}
          >
            Upload Update Package
          </Button>
        </div>
      ) : (
        <p role="status">The local update runner is unavailable.</p>
      )}
      {job && (
        <div className="admin-software-upgrade-progress">
          <div role="status">
            {job.status === 'succeeded'
              ? tr('admin.settings.upToDate')
              : labels[job.status]}{' '}
            {job.message}
          </div>
          {job.version && (
            <div className="admin-settings-description">
              {[job.version, job.commit, job.platform]
                .filter(Boolean)
                .join(' · ')}
            </div>
          )}
          {working && (
            <div
              className="admin-software-upgrade-bar"
              role="progressbar"
              aria-label="Local update progress"
            >
              <div className="admin-software-upgrade-bar-fill" />
            </div>
          )}
          {job.status === 'ready' && state?.enabled && (
            <Button
              tone="neutral"
              isDisabled={busy}
              onPress={() => void submit(true)}
            >
              Install Update
            </Button>
          )}
        </div>
      )}
      {error && <div role="alert">{error}</div>}
    </SettingsRow>
  )
}
