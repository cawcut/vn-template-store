import { useState, type ReactNode } from 'react'
import { LoadingDots } from '../LoadingDots'
import { translate as tr, useT } from '../../i18n/runtime'
import { Button, Link } from 'react-aria-components'
import './styles.css'
import { pageWindow } from './pageWindow'
export { pageWindow } from './pageWindow'

export function Pagination({
  page,
  total,
  href,
  onPageChange,
  isLoading = false,
}: {
  isLoading?: boolean
  page: number
  total: number
} & (
  | { href: (page: number) => string; onPageChange?: never }
  | { onPageChange: (page: number) => void; href?: never }
)) {
  const tr = useT()
  const [pendingControl, setPendingControl] = useState<string>()
  if (total <= 1) return null
  function control(
    target: number,
    key: string,
    label: string,
    children: ReactNode,
    current = false
  ) {
    const disabled = isLoading || target < 1 || target > total
    const loading = (isLoading && pendingControl === key) || undefined
    const props = {
      className: 'showcase-page-control',
      isDisabled: disabled,
      'aria-label': label,
      'aria-busy': loading,
      'data-loading': loading,
      'aria-current': current ? ('page' as const) : undefined,
      onPress: () => {
        setPendingControl(key)
        onPageChange?.(target)
      },
    }
    const content = loading ? <LoadingDots decorative /> : children
    return onPageChange ? (
      <Button key={key} {...props}>
        {content}
      </Button>
    ) : (
      <Link key={key} {...props} href={disabled ? undefined : href?.(target)}>
        {content}
      </Link>
    )
  }
  return (
    <nav
      className="showcase-pagination"
      aria-busy={isLoading || undefined}
      aria-label={tr('showcase.pagination.pagination')}
    >
      {control(
        page - 1,
        'previous',
        tr('showcase.pagination.previousPage'),
        '‹'
      )}
      {pageWindow(page, total).map((value) =>
        typeof value === 'string' ? (
          <span key={value} aria-hidden="true">
            …
          </span>
        ) : (
          control(
            value,
            String(value),
            tr('common.pagination.page', { page: value }),
            value,
            value === page
          )
        )
      )}
      {control(page + 1, 'next', tr('showcase.pagination.nextPage'), '›')}
    </nav>
  )
}
