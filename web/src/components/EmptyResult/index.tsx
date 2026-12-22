import { translate as tr, useT, useRichT } from '../../i18n/runtime'
import { FileText } from 'lucide-react'
import { Icon } from '../Icon'
import type { ReactNode } from 'react'
import { Link } from 'react-aria-components'
import { Button } from '../Button'
import { ButtonInline } from '../ButtonInline'
import './styles.css'

export default function EmptyResult({
  title,
  className = '',
  description,
  icon,
  action,
  noMatch,
  role = 'status',
  headingTag: Title = 'p',
}: {
  className?: string
  title: string
  description?: ReactNode
  icon?: ReactNode
  role?: 'status' | 'alert'
  headingTag?: 'p' | 'h1' | 'h2'
  noMatch?: { onReset: () => void; hasFilters?: boolean; itemsLabel: string }
  action?:
    | { label: string; href: string }
    | { label: string; onPress: () => void; variant?: 'inline' | 'emphasis' }
}) {
  const tr = useT()
  const rich = useRichT()

  return (
    <div className={`ui-empty-result ${className}`} role={role}>
      {icon !== null && (
        <div className="ui-empty-icon" aria-hidden="true">
          {icon ?? <Icon icon={FileText} />}
        </div>
      )}
      <div>
        <Title className="ui-empty-title">
          {noMatch ? tr('common.empty.weCouldnTFindAMatch') : title}
        </Title>
        {noMatch ? (
          <p className="ui-empty-description">
            {rich('common.empty.noMatchDescription', {
              items: noMatch.itemsLabel,
              action: noMatch.hasFilters
                ? tr('common.actions.clearFiltersAndSearch')
                : tr('common.actions.clearSearch'),
              br: () => <br />,
              reset: (chunks) => (
                <ButtonInline onPress={noMatch.onReset}>{chunks}</ButtonInline>
              ),
            })}
          </p>
        ) : (
          description && <p className="ui-empty-description">{description}</p>
        )}
      </div>
      {!noMatch &&
        action &&
        ('href' in action ? (
          <Link className="ui-button ui-empty-action-link" href={action.href}>
            {action.label}
          </Link>
        ) : action.variant === 'emphasis' ? (
          <Button onPress={action.onPress}>{action.label}</Button>
        ) : (
          <ButtonInline onPress={action.onPress}>{action.label}</ButtonInline>
        ))}
    </div>
  )
}
