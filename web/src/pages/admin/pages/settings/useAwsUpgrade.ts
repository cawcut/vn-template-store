import { adminStorageKey } from '../../api/location'
import { useEffect, useState, useSyncExternalStore } from 'react'
import { apiFetch } from '../../api/request'

type UpgradeStatus = 'queued' | 'running' | 'succeeded' | 'failed'
type Execution = {
  execution_id: string
  target_version: string
  status: UpgradeStatus
  phase?: 'stack'
}

const storageKey = 'vn-template-store-aws-upgrade'
const running = (status: UpgradeStatus) =>
  status === 'queued' || status === 'running'

function readExecution(key: string): Execution | null {
  try {
    const value = JSON.parse(localStorage.getItem(key) ?? 'null')
    if (
      typeof value?.execution_id === 'string' &&
      /^[0-9a-f-]{36}$/i.test(value.execution_id) &&
      typeof value.target_version === 'string' &&
      ['queued', 'running', 'succeeded', 'failed'].includes(value.status)
    ) {
      return value as Execution
    }
  } catch {
    /* The browser can disable local storage. */
  }
  return null
}

function saveExecution(key: string, value: Execution) {
  try {
    localStorage.setItem(key, JSON.stringify(value))
  } catch {
    /* The open page can still poll. */
  }
}

function requestId(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16))
  bytes[6] = (bytes[6] & 0x0f) | 0x40
  bytes[8] = (bytes[8] & 0x3f) | 0x80
  const hex = Array.from(bytes, (value) =>
    value.toString(16).padStart(2, '0')
  ).join('')
  return [
    hex.slice(0, 8),
    hex.slice(8, 12),
    hex.slice(12, 16),
    hex.slice(16, 20),
    hex.slice(20),
  ].join('-')
}

type Snapshot = { execution: Execution | null; submitting: boolean }
const snapshots = new Map<string, Snapshot>()
const listeners = new Set<() => void>()
const emptySnapshot: Snapshot = { execution: null, submitting: false }

function getSnapshot(key: string): Snapshot {
  let snapshot = snapshots.get(key)
  if (!snapshot) {
    snapshot = { execution: readExecution(key), submitting: false }
    snapshots.set(key, snapshot)
  }
  return snapshot
}

function publish(key: string, patch: Partial<Snapshot>) {
  snapshots.set(key, { ...getSnapshot(key), ...patch })
  listeners.forEach((listener) => listener())
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

export function useAwsUpgrade() {
  const key = adminStorageKey(storageKey)
  const { execution, submitting } = useSyncExternalStore(
    subscribe,
    () => getSnapshot(key),
    () => emptySnapshot
  )
  const [reconnecting, setReconnecting] = useState(false)
  const activeId =
    execution && running(execution.status) ? execution.execution_id : null

  useEffect(() => {
    if (!activeId) return
    const controller = new AbortController()
    let timer: number | undefined

    async function poll() {
      try {
        const response = await apiFetch(
          `/api/admin/software-upgrade/${activeId}`,
          { signal: controller.signal },
          { silent: true }
        )
        const result = (await response.json()) as Execution
        if (controller.signal.aborted) return
        saveExecution(key, result)
        publish(key, { execution: result })
        setReconnecting(false)
        if (!running(result.status)) return
      } catch {
        if (controller.signal.aborted) return
        setReconnecting(true)
      }
      timer = window.setTimeout(() => void poll(), 4000)
    }

    void poll()
    return () => {
      controller.abort()
      window.clearTimeout(timer)
    }
  }, [activeId, key])

  async function start(version: string) {
    const current = getSnapshot(key)
    if (
      current.submitting ||
      (current.execution && running(current.execution.status))
    )
      return
    publish(key, { submitting: true })
    try {
      const id = requestId()
      const response = await apiFetch('/api/admin/software-upgrade', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ target_version: version, request_id: id }),
      })
      const result = (await response.json()) as Execution
      saveExecution(key, result)
      publish(key, { execution: result })
      setReconnecting(false)
    } finally {
      publish(key, { submitting: false })
    }
  }

  return {
    execution,
    reconnecting,
    busy: Boolean(activeId) || submitting,
    start,
  }
}
