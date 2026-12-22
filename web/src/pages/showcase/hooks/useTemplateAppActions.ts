import { useEffect, useRef, useState } from 'react'
import type { TemplateDetail } from '../../../api/showcase'
import {
  launchVNApp,
  vnDownloadUrl,
  vnPlatform,
  isEmbeddedBrowser,
  VN_DOWNLOAD,
} from '../../../utils/vnApp'
export function useTemplateAppActions(detail?: TemplateDetail) {
  const launchCleanup = useRef<(() => void) | undefined>(undefined)
  const [downloadUrl, setDownloadUrl] = useState(VN_DOWNLOAD)
  const [embeddedHint, setEmbeddedHint] = useState(false)
  useEffect(() => {
    setDownloadUrl(vnDownloadUrl(navigator.userAgent, navigator.maxTouchPoints))
    return () => launchCleanup.current?.()
  }, [])
  function openApp(event?: { preventDefault: () => void }) {
    if (!detail) return
    if (isEmbeddedBrowser(navigator.userAgent)) {
      event?.preventDefault()
      setEmbeddedHint(true)
      return
    }
    if (
      vnPlatform(navigator.userAgent, navigator.maxTouchPoints) === 'desktop'
    ) {
      event?.preventDefault()
      return
    }
    event?.preventDefault()
    launchCleanup.current?.()
    launchCleanup.current = launchVNApp(detail.app_link)
  }
  return {
    openApp,
    downloadUrl,
    embeddedHint,
    setEmbeddedHint,
    beforeSave: () => launchCleanup.current?.(),
  }
}
