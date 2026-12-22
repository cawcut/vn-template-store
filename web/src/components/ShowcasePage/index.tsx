import type { ComponentProps } from 'react'
import type { BreadcrumbItem } from '../Breadcrumbs'
import { ShowcaseBreadcrumbs } from './ShowcaseBreadcrumbs'
import './styles.css'
export { ShowcaseBreadcrumbs }
export function ShowcasePage({
  children,
  breadcrumbs,
  className,
  ...props
}: ComponentProps<'main'> & { breadcrumbs?: BreadcrumbItem[] }) {
  return (
    <main {...props} className={`showcase${className ? ` ${className}` : ''}`}>
      {breadcrumbs && <ShowcaseBreadcrumbs items={breadcrumbs} />}
      {children}
    </main>
  )
}
