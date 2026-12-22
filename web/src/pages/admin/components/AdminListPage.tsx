import type { ComponentProps } from 'react'

export function AdminListPage(props: ComponentProps<'div'>) {
  return (
    <div {...props} className={`admin-list-page ${props.className ?? ''}`} />
  )
}
