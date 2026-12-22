import { QueryClient } from '@tanstack/react-query'
export function createAdminQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: {
        networkMode: 'always',
        retry: false,
        staleTime: 0,
        gcTime: 10 * 60_000,
        refetchOnMount: 'always',
        refetchOnReconnect: 'always',
        refetchOnWindowFocus: true,
      },
      mutations: { networkMode: 'always', retry: false, gcTime: 0 },
    },
  })
}
