import { Breadcrumbs, type BreadcrumbItem } from '../Breadcrumbs'
import { useT } from '../../i18n/runtime'
export function ShowcaseBreadcrumbs({ items }: { items: BreadcrumbItem[] }) {
  const tr = useT()
  return (
    <Breadcrumbs
      className="showcase-breadcrumbs"
      items={[
        { id: 'templates', label: tr('showcase.text.templates'), href: '/' },
        ...items,
      ]}
    />
  )
}
