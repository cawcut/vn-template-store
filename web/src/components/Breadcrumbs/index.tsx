import { translate as tr, useT } from '../../i18n/runtime'
import { ChevronRight } from 'lucide-react'
import { Icon } from '../Icon'
import {
  Breadcrumb,
  Breadcrumbs as AriaBreadcrumbs,
  Button,
  Link,
  Menu,
  MenuItem,
  MenuTrigger,
  Popover,
} from 'react-aria-components'
import './styles.css'

export type BreadcrumbItem = {
  id: string
  label: string
  href?: string
  isDisabled?: boolean
}
export function Breadcrumbs({
  items,
  tone = 'neutral',
  titleCurrent = false,
  isDisabled = false,
  maxVisible = 4,
  className = '',
}: {
  items: BreadcrumbItem[]
  tone?: 'neutral' | 'emphasis'
  titleCurrent?: boolean
  isDisabled?: boolean
  maxVisible?: number
  className?: string
}) {
  const tr = useT()

  const limit = Math.max(3, maxVisible)
  const collapsed = items.length > limit
  const hidden = collapsed ? items.slice(1, items.length - (limit - 2)) : []
  const visible = collapsed
    ? [items[0], ...items.slice(items.length - (limit - 2))]
    : items
  function separator() {
    return (
      <Icon
        icon={ChevronRight}
        className="ui-breadcrumb-separator"
        color="currentColor"
      />
    )
  }
  return (
    <AriaBreadcrumbs
      aria-label={tr('common.navigation.breadcrumb')}
      className={`ui-breadcrumbs ${className}`}
      data-tone={tone}
      data-title-current={titleCurrent || undefined}
      data-disabled={isDisabled || undefined}
    >
      {visible.map((item, index) => [
        collapsed && index === 1 ? (
          <Breadcrumb key="overflow" className="ui-breadcrumb">
            {separator()}
            <MenuTrigger>
              <Button
                className="ui-breadcrumb-overflow"
                aria-label={tr('common.navigation.showHiddenPages')}
                isDisabled={isDisabled}
              >
                …
              </Button>
              <Popover
                className="ui-breadcrumb-menu-popover"
                placement="bottom start"
                offset={4}
              >
                <Menu
                  aria-label={tr('common.navigation.hiddenPages')}
                  className="ui-breadcrumb-menu"
                  items={hidden}
                >
                  {(entry) => (
                    <MenuItem
                      id={entry.id}
                      href={entry.href}
                      isDisabled={isDisabled || entry.isDisabled}
                      className="ui-breadcrumb-menu-item"
                    >
                      {entry.label}
                    </MenuItem>
                  )}
                </Menu>
              </Popover>
            </MenuTrigger>
          </Breadcrumb>
        ) : null,
        <Breadcrumb key={item.id} className="ui-breadcrumb">
          {index > 0 && separator()}
          {index === visible.length - 1 ? (
            <span
              className="ui-breadcrumb-current"
              aria-current="page"
              title={item.label}
            >
              {item.label}
            </span>
          ) : (
            <Link
              className="ui-breadcrumb-link"
              href={item.href}
              isDisabled={isDisabled || item.isDisabled}
            >
              <span title={item.label}>{item.label}</span>
            </Link>
          )}
        </Breadcrumb>,
      ])}
    </AriaBreadcrumbs>
  )
}
