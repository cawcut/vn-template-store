import { staticResource } from '../../../api/staticData'
import { useEffect, useRef, useState } from 'react'
import { getCachedHomeResource, getHomeResource } from '../../../api/homeCache'
import {
  SHOWCASE_REQUEST_TIMEOUT_MS,
  showcaseLoadFailure,
  type ShowcaseLoadFailure,
} from '../../../api/networkError'

export function usePublicResource<T>(path: string | null, cache = false) {
  const [result, setResult] = useState<{
    path: string | null
    data?: T
    error?: ShowcaseLoadFailure
  }>(() => ({
    path,
    data: path
      ? (staticResource<T>(path) ??
        (cache ? getCachedHomeResource<T>(path) : undefined))
      : undefined,
  }))
  const [attempt, setAttempt] = useState(0)
  const retryPath = useRef<string | null>(null)
  useEffect(() => {
    if (!path) return
    const published = staticResource<T>(path)
    if (published !== undefined && attempt === 0) {
      setResult({ path, data: published })
      return
    }
    const skipShowcaseDebug = retryPath.current === path
    retryPath.current = null
    const controller = new AbortController()
    setResult({
      path,
      data:
        cache && !skipShowcaseDebug
          ? getCachedHomeResource<T>(path)
          : undefined,
    })
    const display = (data: T) => {
      if (!controller.signal.aborted) setResult({ path, data })
    }
    void getHomeResource<T>(
      path,
      {
        signal: controller.signal,
        timeout: SHOWCASE_REQUEST_TIMEOUT_MS,
        silentNetworkError: true,
        skipShowcaseDebug,
      },
      cache ? path : undefined,
      display
    )
      .then(display)
      .catch((error: unknown) => {
        if (!controller.signal.aborted) {
          setResult({ path, error: showcaseLoadFailure(error) })
        }
      })
    return () => controller.abort()
  }, [path, attempt, cache])
  return {
    ...(result.path === path ? result : { data: undefined, error: undefined }),
    retry: () => {
      retryPath.current = path
      setAttempt((x) => x + 1)
    },
  }
}
