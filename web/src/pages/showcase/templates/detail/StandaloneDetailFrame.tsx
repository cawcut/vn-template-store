import { type ReactNode } from 'react'
import { ShowcasePage } from '../../../../components/ShowcasePage'
import { ShowcaseSectionHeader } from '../../../../components/ShowcaseSectionHeader'
import { useT } from '../../../../i18n/runtime'
import type { TemplateDetail } from '../../../../api/showcase'
import { collectionPath } from '../../../../../../src/showcase-routes'
import { useRelatedTemplates } from '../../hooks/useRelatedTemplates'
import { useShowcase } from '../../layout/ShowcaseContext'
import { RelatedTemplateList } from './RelatedTemplateList'
import './StandaloneDetailFrame.css'

export function StandaloneDetailFrame({
  detail,
  children,
  mobileAction,
}: {
  detail?: TemplateDetail
  children: ReactNode
  mobileAction?: ReactNode
}) {
  const tr = useT()
  const { category, related, items } = useRelatedTemplates(detail)
  const { collection } = useShowcase()
  const parent = collection.data
    ? {
        id: 'collection',
        label: collection.data.name,
        href: collectionPath(collection.data.slug ?? collection.data.id),
      }
    : category?.slug
      ? {
          id: 'category',
          label: category.name,
          href: `/category/${encodeURIComponent(category.slug)}`,
        }
      : undefined
  return (
    <ShowcasePage
      className="showcase-standalone"
      breadcrumbs={[
        ...(parent ? [parent] : []),
        {
          id: 'template',
          label:
            detail?.title ?? tr('showcase.templateDetailPage.templateDetails'),
        },
      ]}
    >
      <div className="showcase-standalone-panel">{children}</div>
      {mobileAction && (
        <div className="showcase-standalone-mobile-action">{mobileAction}</div>
      )}
      {category && (items.length > 0 || !related.data || related.error) && (
        <section className="showcase-related">
          <ShowcaseSectionHeader
            title={tr('showcase.preview.findMore')}
            href="/"
          />
          <RelatedTemplateList
            items={items}
            pending={!related.data && !related.error}
            failure={related.error}
            retry={related.retry}
          />
        </section>
      )}
    </ShowcasePage>
  )
}
