import type { ReactNode } from 'react'
import { ShowcaseButton } from '../ShowcaseButton'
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
      <ShowcaseButton
        variant="secondary"
        className="showcase-view-all"
        href={href}
      >
        {tr('common.actions.viewAll')}
      </ShowcaseButton>
    </header>
  )
}
