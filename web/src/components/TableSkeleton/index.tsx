import { SkeletonBlock, SkeletonLoader } from '../Skeleton'
import './styles.css'

export type SkeletonColumn = { label: string; className?: string }

export function TableSkeleton({
  columns,
  tableClassName = '',
  label,
  rows = 6,
}: {
  columns: SkeletonColumn[]
  tableClassName?: string
  label: string
  rows?: number
}) {
  return (
    <div
      className="admin-table-wrap admin-table-skeleton"
      role="status"
      aria-label={label}
      aria-busy="true"
    >
      <table className={`admin-table ${tableClassName}`} aria-hidden="true">
        <colgroup>
          {columns.map((column) => (
            <col key={column.label} className={column.className} />
          ))}
        </colgroup>
        <thead>
          <tr>
            {columns.map((column) => (
              <th key={column.label}>
                <SkeletonLoader className="admin-table-skeleton-bar">
                  <SkeletonBlock width="100%" height="100%" rounded={false} />
                </SkeletonLoader>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {Array.from({ length: rows }, (_, index) => (
            <tr key={index}>
              {columns.map((column) => (
                <td key={column.label}>
                  <SkeletonLoader className="admin-table-skeleton-bar">
                    <SkeletonBlock width="100%" height="100%" rounded={false} />
                  </SkeletonLoader>
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
