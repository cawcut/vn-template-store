import { useT } from '../../../i18n/runtime'
import { useLocation } from 'react-router-dom'

import { Image } from '../../../components/Image'
import { type CSSProperties } from 'react'
import { ChevronRight } from 'lucide-react'
import { Link } from 'react-aria-components'
import { ShowcaseBreadcrumbs } from '../../../components/ShowcasePage'
import { Icon } from '../../../components/Icon'
import { CollectionHotBadge } from '../collections/CollectionHotBadge'
import { topicGradientIndex } from '../lib/topicGradient'

export function TopicHeader({
  name,
  description,
  banner,
  featured = false,
  seed,
}: {
  name: string
  description?: string
  banner?: string | null
  featured?: boolean
  seed: string
}) {
  const tr = useT()

  const location = useLocation()
  const Title = location.pathname.includes('/template/') ? 'h2' : 'h1'
  const bannerSource = seed.startsWith('tag:') ? undefined : banner
  return (
    <section className="collection-detail-header">
      <ShowcaseBreadcrumbs items={[{ id: seed, label: name }]} />
      <div
        className="collection-detail-hero"
        style={
          {
            '--topic-gradient': `var(--color-topic-gradient-${topicGradientIndex(seed)})`,
          } as CSSProperties
        }
      >
        {bannerSource && <Image src={bannerSource} alt="" />}
        {featured && <CollectionHotBadge />}
        <div className="collection-detail-copy">
          <Title>{name}</Title>
          {description && <p>{description}</p>}
        </div>
        <Link href="/" className="collection-more-templates">
          <span>{tr('common.feedback.moreTemplates')}</span>
          <Icon
            icon={ChevronRight}
            size="var(--sizing-collection-action-icon, 20px)"
          />
        </Link>
      </div>
    </section>
  )
}
