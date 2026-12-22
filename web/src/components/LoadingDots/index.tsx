import { useT } from '../../i18n/runtime'
import './styles.css'

export function LoadingDots({
  className = '',
  decorative = false,
}: {
  className?: string
  decorative?: boolean
}) {
  const tr = useT()
  return (
    <span
      className={`ui-loading-dots ${className}`}
      role={decorative ? undefined : 'progressbar'}
      aria-label={decorative ? undefined : tr('common.feedback.loading')}
      aria-hidden={decorative || undefined}
    >
      <span />
      <span />
      <span />
    </span>
  )
}
