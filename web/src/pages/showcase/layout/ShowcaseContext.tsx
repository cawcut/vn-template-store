import { createContext, useContext, type RefObject } from 'react'
import type { Category, Collection } from '../../../api/showcase'
import type { TemplateResultCache } from '../lib/templateResults'
import type { usePublicResource } from '../hooks/usePublicResource'
export interface ShowcaseContextValue {
  store: string
  templateCache: TemplateResultCache
  searchQuery: string
  setSearchQuery: (value: string) => void
  searchPending: boolean
  setSearchAvailable: (available: boolean) => void
  collectionName: string | null
  categories: ReturnType<typeof usePublicResource<{ items: Category[] }>>
  categoryFilter: string
  setCategoryFilter: (value: string) => void
  categorySlug: string | null
  tagName: string | null
  collection: ReturnType<typeof usePublicResource<Collection>>
  scrollArea: RefObject<HTMLDivElement | null>
}
export const ShowcaseContext = createContext<ShowcaseContextValue>(null!)
export const useShowcase = () => useContext(ShowcaseContext)
