import { translate as tr, useT } from '../../../../i18n/runtime'
import { useEffect, useState } from 'react'
import { useParams } from 'react-router-dom'
import { adminApi } from '../../api/client'
import type { AdminCollection } from '../../api/content'
import { TemplatesPage } from '../templates/TemplatesPage'
import { TableSkeleton } from '../../../../components/TableSkeleton'
import EmptyResult from '../../../../components/EmptyResult'

export function CollectionTemplatesPage() {
  const tr = useT()

  const { collectionId } = useParams()
  const [collection, setCollection] = useState<AdminCollection>()
  const [error, setError] = useState(false)
  useEffect(() => {
    const controller = new AbortController()
    setCollection(undefined)
    setError(false)
    void adminApi<{ items: AdminCollection[] }>('/collections', {
      signal: controller.signal,
    })
      .then((data) => {
        const found = data.items.find(
          (item) => item.id === Number(collectionId)
        )
        if (!found)
          throw new Error(
            tr('admin.collectionTemplatesPage.collectionNotFound')
          )
        setCollection(found)
      })
      .catch(() => {
        if (!controller.signal.aborted) setError(true)
      })
    return () => controller.abort()
  }, [collectionId])
  if (error)
    return (
      <EmptyResult
        title={tr('admin.collectionTemplatesPage.couldNotLoadCollection')}
      />
    )
  if (!collection)
    return (
      <TableSkeleton
        label={tr('admin.collectionTemplatesPage.loadingCollectionTemplates')}
        columns={[
          { label: tr('admin.collectionTemplatesPage.template') },
          { label: tr('common.fields.category') },
          { label: tr('common.fields.status') },
          { label: tr('admin.collectionTemplatesPage.publish') },
          { label: tr('common.fields.created') },
          {
            label: tr('admin.collectionTemplatesPage.actions'),
            className: 'admin-actions-column',
          },
        ]}
      />
    )
  return <TemplatesPage key={collection.id} collection={collection} />
}
