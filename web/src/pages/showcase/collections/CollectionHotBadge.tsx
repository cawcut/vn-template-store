import { useT } from '../../../i18n/runtime'

import { Star } from 'lucide-react'
import { Icon } from '../../../components/Icon'

export function CollectionHotBadge() {
  const tr = useT()

  return (
    <span className="collection-featured-badge">
      <Icon
        icon={Star}
        size="1em"
        color="currentColor"
        style={{ fill: 'currentColor' }}
      />
      {tr('showcase.text.hOT')}
    </span>
  )
}
