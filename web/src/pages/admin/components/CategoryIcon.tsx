import { Shapes } from 'lucide-react'
import { Icon } from '../../../components/Icon'
import './category-icon.css'

/** The same fallback for category rows and category choices. */
export function CategoryIcon({ icon }: { icon?: string | null }) {
  const isDefault = !icon?.trim()
  return (
    <span
      className="category-icon"
      data-default={isDefault || undefined}
      aria-hidden="true"
    >
      {isDefault ? (
        <Icon icon={Shapes} size={14} color="var(--color-neutral-08)" />
      ) : (
        icon
      )}
    </span>
  )
}
