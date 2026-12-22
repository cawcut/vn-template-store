import { useEffect, useState } from 'react'

type PreviewDebugMode = 'off' | 'error' | 'timeout'
const storageKey = 'vn-showcase-preview-debug'
const eventName = 'showcase-preview-debug'
function readMode(): PreviewDebugMode {
  try {
    const value = sessionStorage.getItem(storageKey)
    return value === 'error' || value === 'timeout' ? value : 'off'
  } catch {
    return 'off'
  }
}
declare global {
  interface Window {
    showcasePreviewDebug: (mode?: PreviewDebugMode) => PreviewDebugMode
  }
}
if (typeof window !== 'undefined') {
  window.showcasePreviewDebug = (mode) => {
    if (mode === undefined) return readMode()
    if (!['off', 'error', 'timeout'].includes(mode))
      throw new TypeError('Unknown preview debug mode')
    try {
      if (mode === 'off') sessionStorage.removeItem(storageKey)
      else sessionStorage.setItem(storageKey, mode)
    } catch {
      /* Storage may be unavailable in private browsing. */
    }
    window.dispatchEvent(new CustomEvent(eventName, { detail: mode }))
    return mode
  }
}
/** Explicit tab-scoped opt-in, including production static preview verification. */
export function usePreviewDebug() {
  const [mode, setMode] = useState<PreviewDebugMode>('off')
  useEffect(() => {
    setMode(readMode())
    const change = (event: Event) =>
      setMode((event as CustomEvent<PreviewDebugMode>).detail)
    window.addEventListener(eventName, change)
    return () => window.removeEventListener(eventName, change)
  }, [])
  return mode
}
