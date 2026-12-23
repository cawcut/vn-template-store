import type { StoreProfile } from '../../../api/showcase'
import { updateSiteLanguage } from '../../../api/siteLanguage'
import { useEffect, useState } from 'react'
import { staticResource } from '../../../api/staticData'
import { getCachedHomeResource, getHomeResource } from '../../../api/homeCache'

import { SHOWCASE_REQUEST_TIMEOUT_MS } from '../../../api/networkError'

/** Render the published identity first, then refresh independently of publishing. */
export function useStoreProfile() {
  const [data, setData] = useState<StoreProfile | undefined>(
    () =>
      staticResource<StoreProfile>('store') ??
      getCachedHomeResource<StoreProfile>('store')
  )
  useEffect(() => {
    const controller = new AbortController()
    const published = staticResource<StoreProfile>('store')
    void getHomeResource<StoreProfile>(
      'store',
      {
        signal: controller.signal,
        timeout: SHOWCASE_REQUEST_TIMEOUT_MS,
        silentNetworkError: true,
      },
      'store',
      (cached) => {
        if (!published && !controller.signal.aborted) setData(cached)
      },
      { refreshPublished: true }
    )
      .then((profile) => {
        if (!controller.signal.aborted) {
          setData(profile)
          updateSiteLanguage(profile.site_language)
        }
      })
      .catch(() => {
        // A failed refresh keeps the published identity and all static content usable.
      })
    return () => controller.abort()
  }, [])
  return { data }
}
