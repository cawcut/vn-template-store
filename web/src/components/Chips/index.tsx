import { translate as tr, useT } from '../../i18n/runtime'
import { Image } from '../Image'
import { X } from 'lucide-react'
import { Icon } from '../Icon'
import { Button, Tag, TagGroup, TagList } from 'react-aria-components'
import './styles.css'

export type ChipItem = { id: number; label: string; image?: string }

export function Chips({
  items,
  onRemove,
  isDisabled = false,
  ariaLabel,
}: {
  items: ChipItem[]
  onRemove: (ids: Set<number>) => void
  isDisabled?: boolean
  ariaLabel: string
}) {
  const tr = useT()

  return (
    <TagGroup
      className="chips"
      aria-label={ariaLabel}
      onRemove={
        isDisabled
          ? undefined
          : (keys) => onRemove(new Set([...keys].map(Number)))
      }
    >
      <TagList items={items} className="chips-list">
        {(item) => (
          <Tag id={item.id} textValue={item.label} className="chip">
            {item.image ? (
              <Image className="chip-image" src={item.image} alt="" />
            ) : (
              <span className="chip-image chip-placeholder" aria-hidden="true">
                ▦
              </span>
            )}
            <span className="chip-label" title={item.label}>
              {item.label}
            </span>
            {!isDisabled && (
              <Button
                slot="remove"
                className="chip-remove"
                aria-label={tr('common.feedback.removeLabel', {
                  label: item.label,
                })}
              >
                <Icon icon={X} size={12} />
              </Button>
            )}
          </Tag>
        )}
      </TagList>
    </TagGroup>
  )
}
