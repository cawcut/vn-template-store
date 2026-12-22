import { useSearchParams } from 'react-router-dom'

/** Preview the initial empty state without reading or changing stored data. */
export function useDebugEmpty() {
  const [params] = useSearchParams()
  return import.meta.env.DEV && params.get('debug') === 'empty'
}
