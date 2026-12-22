import { openAdminQueryChannel } from './invalidation'
import { invalidateAdminCache } from '../api/cache'
import {
  useMutation,
  useQueryClient,
  type QueryKey,
} from '@tanstack/react-query'
import { useAdminQueryRuntime, useAdminQueryScope } from './AdminQueryProvider'

export function broadcastAdminChange(
  scope: string,
  path: string,
  type = 'change'
) {
  const channel = openAdminQueryChannel()
  if (!channel) return
  try {
    channel.postMessage({ scope, path, type })
  } catch {
    // Optional cross-tab feedback cannot fail a completed server mutation.
  } finally {
    channel.close()
  }
}
export function useAdminMutation<T, V = void>({
  key,
  resources,
  action,
  update,
  path,
}: {
  key: QueryKey
  resources: QueryKey[]
  action: (value: V) => Promise<T>
  update?: (data: T, variables: V) => void
  path: string
}) {
  const client = useQueryClient()
  const runtime = useAdminQueryRuntime()
  const scope = useAdminQueryScope()
  const controller = runtime.persistence(scope)
  return useMutation<T, Error, V>({
    mutationKey: key,
    scope: { id: JSON.stringify(resources) },
    mutationFn: async (value) => {
      await controller.startWrite(resources)
      try {
        const data = await action(value)
        if (!controller.isActive()) return data
        await invalidateAdminCache()
        await Promise.all(
          resources.map((queryKey) => client.cancelQueries({ queryKey }))
        )
        update?.(data, value)
        await controller.finishWrite(resources)
        broadcastAdminChange(scope, path)
        // Read failures have their own network feedback and never undo a completed write.
        void Promise.all(
          resources.map((queryKey) =>
            client.refetchQueries({ queryKey, type: 'active' })
          )
        ).catch(() => {})
        return data
      } catch (cause) {
        await Promise.all(
          resources.map((queryKey) =>
            client.invalidateQueries({ queryKey, refetchType: 'none' })
          )
        )
        await controller.finishWrite(resources)
        throw cause
      }
    },
  })
}
