import type { Collection } from '../../../api/showcase'
import { CollectionCarousel } from './CollectionCarousel'

export function HomeCollections({
  collections,
}: {
  collections?: { items: Collection[] }
}) {
  const homeCollections = [...(collections?.items ?? [])].sort(
    (first, second) => Number(second.featured) - Number(first.featured)
  )
  return homeCollections.length ? (
    <CollectionCarousel items={homeCollections} />
  ) : null
}
