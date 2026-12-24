import { useSyncExternalStore } from 'react'
const subscribe = () => () => {}
const client = () => true
const server = () => false
/** Keep the first hydrated render identical to SSR before resolving browser-only URLs. */
export function useHydrated() {
  return useSyncExternalStore(subscribe, client, server)
}
