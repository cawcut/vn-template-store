import { useEffect, useState } from 'react'
import { adminApi } from '../../api/client'

export function useUploadLimits(enabled = true) {
  const [maxBytes, setMaxBytes] = useState<number | null>(null)
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    if (!enabled) return
    const controller = new AbortController()
    setMaxBytes(null)
    setFailed(false)
    void adminApi<{ max_upload_bytes: number }>('/uploads/limits', {
      signal: controller.signal,
    })
      .then((limits) => {
        if (!controller.signal.aborted) setMaxBytes(limits.max_upload_bytes)
      })
      .catch(() => {
        if (!controller.signal.aborted) setFailed(true)
      })
    return () => controller.abort()
  }, [enabled])
  return {
    maxBytes,
    failed,
  }
}
