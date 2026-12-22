import { useT } from '../../../i18n/runtime'
import { collectionCoverUrl, type Collection } from '../../../api/showcase'
import { TopicHeader } from '../shared/TopicHeader'

export function CollectionHeader({
  id,
  name,
  collection,
}: {
  id: string
  name?: string
  collection?: Collection
}) {
  const tr = useT()

  return (
    <TopicHeader
      name={
        name ?? collection?.name ?? tr('showcase.collectionHeader.collection')
      }
      description={collection?.description}
      banner={collectionCoverUrl(collection)}
      featured={collection?.featured}
      seed={`collection:${name ?? id}`}
    />
  )
}
