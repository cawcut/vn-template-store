import { useT } from '../../../i18n/runtime'

import { ShowcaseLoadError } from '../shared/ShowcaseLoadError'
import { useEffect } from 'react'
import { useLocation, useParams, useSearchParams } from 'react-router-dom'
import type { Collection } from '../../../api/showcase'
import { TemplateBrowser } from '../templates/list/TemplateBrowser'
import { CollectionHeader } from '../collections/CollectionHeader'
import { useShowcase } from '../layout/ShowcaseContext'

export function CollectionDetailPage() {
  const tr = useT()
  const { collectionKey } = useParams()
  const location = useLocation()
  const [params, setParams] = useSearchParams()
  const { collection: resource, collectionName } = useShowcase()
  const item = resource.data
  const id = item
    ? String(item.id)
    : (collectionKey ?? params.get('collection_id') ?? '')
  const seed = location.state?.collection as Collection | undefined
  const knownCollection =
    seed &&
    (collectionName
      ? seed.name === collectionName || seed.slug === collectionName
      : seed.id === Number(id))
      ? seed
      : undefined
  useEffect(() => {
    if (!params.has('category_id')) return
    const next = new URLSearchParams(params)
    next.delete('category_id')
    setParams(next, { replace: true, state: location.state })
  }, [params, setParams, location.state])
  const queryId = params.get('collection_id')
  const templateCollectionId =
    item || knownCollection
      ? String((item ?? knownCollection)!.id)
      : queryId && /^[1-9]\d*$/.test(queryId)
        ? queryId
        : !collectionName
          ? id
          : undefined
  const placeholder = resource.error ? (
    <ShowcaseLoadError failure={resource.error} onRetry={resource.retry} />
  ) : undefined

  return (
    <TemplateBrowser
      collectionId={templateCollectionId}
      waitingForCollection={!templateCollectionId}
      beforeList={
        <CollectionHeader
          id={id}
          name={
            item?.name ?? knownCollection?.name ?? collectionName ?? undefined
          }
          collection={item ?? knownCollection}
        />
      }
      afterList={
        (item ?? knownCollection)?.long_description?.trim() ? (
          <section
            className="collection-about"
            aria-labelledby="collection-about-heading"
          >
            <h2 id="collection-about-heading">
              {tr('showcase.collectionAbout', {
                name: (item ?? knownCollection)!.name,
              })}
            </h2>
            <div className="collection-about-body">
              {(item ?? knownCollection)!.long_description}
            </div>
          </section>
        ) : null
      }
      listPlaceholder={placeholder}
    />
  )
}
