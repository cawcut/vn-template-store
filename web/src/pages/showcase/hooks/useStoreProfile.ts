import type { StoreProfile } from '../../../api/showcase'
import { updateSiteLanguage } from '../../../api/siteLanguage'
import { useEffect, useState } from 'react'
import { staticResource } from '../../../api/staticData'
import { getCachedHomeResource } from '../../../api/homeCache'
import { publicApi } from '../../../api/showcase'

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
    void publicApi
      .get<StoreProfile>('store', {
        signal: controller.signal,
        timeout: SHOWCASE_REQUEST_TIMEOUT_MS,
        silentNetworkError: true,
      })
      .then((response) => {
        if (!controller.signal.aborted) {
          setData(response.data)
          updateSiteLanguage(response.data.site_language)
        }
      })
      .catch(() => {
        // A failed refresh keeps the published identity and all static content usable.
      })
    return () => controller.abort()
  }, [])
  return { data }
}
