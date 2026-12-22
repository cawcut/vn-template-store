import type { Category } from '../../../api/showcase'
import { usePublicResource } from './usePublicResource'
export function useCategories(enabled = true) {
  return usePublicResource<{ items: Category[] }>(
    enabled ? 'categories' : null,
    true
  )
}
