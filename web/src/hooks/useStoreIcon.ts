import { useEffect } from 'react'
import defaultIcon from '../../assets/vn-favicon.ico'

/** Share the saved store identity between admin and showcase tabs. */
export function useStoreIcon(logo?: string, ready = true) {
  useEffect(() => {
    if (!ready) return
    let icon = document.querySelector<HTMLLinkElement>('link[rel="icon"]')
    if (!icon) {
      icon = document.createElement('link')
      icon.rel = 'icon'
      document.head.append(icon)
    }
    icon.href = logo || defaultIcon
    icon.removeAttribute('type')
    return () => {
      icon.href = defaultIcon
    }
  }, [logo, ready])
}
