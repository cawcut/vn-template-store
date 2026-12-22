import { translate as tr, useT } from '../../i18n/runtime'
import { pluralize } from '../../utils/pluralize'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { Icon } from '../Icon'
import { Button } from 'react-aria-components'
import { Select } from '../Select'
import './styles.css'

export function PageSelector({
  page,
  pageSize,
  total,
  onPageChange,
  onPageSizeChange,
  isDisabled = false,
  isLoading = false,
  itemLabel = 'items',
  singularItemLabel = 'item',
}: {
  page: number
  pageSize: number
  total: number
  onPageChange: (page: number) => void
  onPageSizeChange: (size: number) => void
  isDisabled?: boolean
  isLoading?: boolean
  itemLabel?: string
  singularItemLabel?: string
}) {
  const tr = useT()

  if (total <= 25) return null

  const lastPage = Math.max(1, Math.ceil(total / pageSize))
  const currentPage = Math.min(lastPage, Math.max(1, page))
  const countLabel = pluralize(total, singularItemLabel, itemLabel)
  const caption =
    total === 0
      ? tr('common.pagination.emptyRange', { resource: countLabel })
      : tr('common.pagination.range', {
          start: ((currentPage - 1) * pageSize + 1).toLocaleString('en-US'),
          end: Math.min(currentPage * pageSize, total).toLocaleString('en-US'),
          total: total.toLocaleString('en-US'),
          resource: countLabel,
        })
  return (
    <nav
      className="admin-page-selector"
      aria-busy={isLoading || undefined}
      aria-label={tr('common.pagination.pagination')}
    >
      <div className="admin-page-selector-controls">
        <div className="admin-page-selector-buttons">
          <Button
            className="admin-page-selector-button"
            aria-label={tr('common.pagination.previousPage')}
            isDisabled={isDisabled || currentPage <= 1 || total === 0}
            onPress={() => {
              onPageChange(currentPage - 1)
            }}
          >
            <Icon icon={ChevronLeft} color="currentColor" />
          </Button>
          <Button
            className="admin-page-selector-button"
            aria-label={tr('common.pagination.nextPage')}
            isDisabled={isDisabled || currentPage >= lastPage || total === 0}
            onPress={() => {
              onPageChange(currentPage + 1)
            }}
          >
            <Icon icon={ChevronRight} color="currentColor" />
          </Button>
        </div>
        <span
          className="admin-page-selector-caption"
          title={caption}
          aria-live="polite"
          aria-atomic="true"
        >
          {caption}
        </span>
      </div>
      <div className="admin-page-selector-settings">
        <span>{tr('common.pagination.rowsPerPage')}</span>
        <Select
          ariaLabel={tr('common.pagination.rowsPerPage')}
          selectedKey={String(pageSize)}
          onSelectionChange={(key) => {
            onPageSizeChange(Number(key))
          }}
          isDisabled={isDisabled}
          options={[25, 50, 100, 200].map((size) => ({
            id: String(size),
            label: String(size),
          }))}
        />
      </div>
    </nav>
  )
}
