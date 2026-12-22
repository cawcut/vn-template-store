import { useT } from '../../../i18n/runtime'

import { Image } from '../../../components/Image'
import { namedCollectionPath } from '../../../../../src/showcase-routes'
import { Link } from 'react-aria-components'
import { collectionCoverUrl, type Collection } from '../../../api/showcase'
import { CollectionHotBadge } from './CollectionHotBadge'

export function CollectionCard({
  item,
  heading: Heading = 'h2',
}: {
  item: Collection
  heading?: 'h2' | 'h3'
}) {
  const tr = useT()

  return (
    <Link
      className="collection-card"
      href={namedCollectionPath(item.slug ?? item.name)}
      routerOptions={{ state: { collection: item } }}
    >
      <div className="collection-cover">
        <Image
          src={collectionCoverUrl(item) || undefined}
          alt=""
          loading="lazy"
        />
        {item.featured && <CollectionHotBadge />}
      </div>
      <div className="collection-card-title">
        <Heading>{item.name}</Heading>
        <span>
          {tr('showcase.collectionCards.otherMessagec42499a4', {
            count: item.template_count,
          })}
        </span>
      </div>
    </Link>
  )
}

export function CollectionCards({ items }: { items: Collection[] }) {
  return (
    <div className="collection-grid">
      {items.map((item) => (
        <CollectionCard key={item.id} item={item} heading="h3" />
      ))}
    </div>
  )
}
