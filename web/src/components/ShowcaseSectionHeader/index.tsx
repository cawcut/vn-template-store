import type { ReactNode } from 'react'
import { Link } from 'react-aria-components'
import { useT } from '../../i18n/runtime'
import './styles.css'
export function ShowcaseSectionHeader({
  title,
  href,
}: {
  title: ReactNode
  href: string
}) {
  const tr = useT()
  return (
    <header className="showcase-section-heading">
      <h2>{title}</h2>
      <Link className="showcase-view-all" href={href}>
        {tr('common.actions.viewAll')}
      </Link>
    </header>
  )
}
