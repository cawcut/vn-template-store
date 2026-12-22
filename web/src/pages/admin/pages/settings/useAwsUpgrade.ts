import { adminStorageKey } from '../../api/location'
import { useEffect, useRef, useState } from 'react'
import { Confirm } from '../../../../components/Confirm'
import { useT } from '../../../../i18n/runtime'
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

function readExecution(): Execution | null {
  try {
    const value = JSON.parse(localStorage.getItem(adminStorageKey(storageKey)) ?? 'null')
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

function saveExecution(value: Execution) {
  try {
    localStorage.setItem(adminStorageKey(storageKey), JSON.stringify(value))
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

export function useAwsUpgrade() {
  const tr = useT()
  const [execution, setExecution] = useState(readExecution)
  const [reconnecting, setReconnecting] = useState(false)
  const [confirming, setConfirming] = useState(false)
  const confirmation = useRef(false)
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
        saveExecution(result)
        setExecution(result)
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
  }, [activeId])

  async function start(version: string) {
    if (activeId || confirmation.current) return
    confirmation.current = true
    setConfirming(true)
    try {
      const id = requestId()
      await Confirm({
        title: tr('admin.settings.confirmAwsUpgrade', { version }),
        body: tr('admin.settings.confirmAwsUpgradeBody'),
        confirmText: tr('admin.settings.startAwsUpgrade'),
        tone: 'emphasis',
        onConfirm: async () => {
          const response = await apiFetch(
            '/api/admin/software-upgrade',
            {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ target_version: version, request_id: id }),
            },
            { silent: true }
          )
          const result = (await response.json()) as Execution
          saveExecution(result)
          setExecution(result)
          setReconnecting(false)
        },
      })
    } finally {
      confirmation.current = false
      setConfirming(false)
    }
  }

  return {
    execution,
    reconnecting,
    busy: Boolean(activeId) || confirming,
    start,
  }
}
