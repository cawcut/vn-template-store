import { translate as tr, useT } from '../../i18n/runtime'
import './styles.css'

export function LoaderBar({ isLoading }: { isLoading: boolean }) {
  const tr = useT()

  if (!isLoading) return null
  return (
    <div
      className="loader-bar"
      role="progressbar"
      aria-label={tr('common.feedback.loadingVariant2001303836')}
    >
      <div className="loader-bar-content" />
    </div>
  )
}
