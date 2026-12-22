import { translate as tr, useT } from '../../../../i18n/runtime'
import { useEffect, useRef, useState } from 'react'

/** Reads only local video metadata; never uploads or plays the selected file. */
export function usePreviewDuration(
  file: File | null,
  onDuration: (seconds: string) => void
) {
  const tr = useT()

  const callback = useRef(onDuration)
  callback.current = onDuration
  const [status, setStatus] = useState('')
  const [isReading, setIsReading] = useState(false)
  useEffect(() => {
    if (!file) {
      setIsReading(false)
      setStatus('')
      return
    }
    const video = document.createElement('video')
    const url = URL.createObjectURL(file)
    let active = true
    setIsReading(true)
    setStatus('')
    const finish = (success: boolean) => {
      if (!active) return
      active = false
      setIsReading(false)
      if (success) {
        callback.current(String(Math.round(video.duration * 1000) / 1000))
        setStatus(
          tr(
            'admin.usePreviewDuration.durationDetectedFromThePreviewVideoYouCanAdjustItIfNeeded'
          )
        )
      } else
        setStatus(
          tr(
            'admin.usePreviewDuration.couldNotReadPreviewDurationEnterItManually'
          )
        )
      clearTimeout(timeout)
      video.removeAttribute('src')
      video.load()
      URL.revokeObjectURL(url)
    }
    video.onloadedmetadata = () =>
      finish(Number.isFinite(video.duration) && video.duration > 0)
    video.onerror = () => finish(false)
    const timeout = setTimeout(() => finish(false), 10000)
    video.preload = 'metadata'
    video.src = url
    return () => {
      active = false
      clearTimeout(timeout)
      video.onloadedmetadata = null
      video.onerror = null
      video.removeAttribute('src')
      video.load()
      URL.revokeObjectURL(url)
    }
  }, [file])
  return { status, isReading }
}
