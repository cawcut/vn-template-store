import type { Template } from '../../../../api/showcase'
import type { ShowcaseLoadFailure } from '../../../../api/networkError'
import { ShowcaseLoadError } from '../../shared/ShowcaseLoadError'
import { TemplateList } from '../list/TemplateList'

/** Display the first recommendation batch without local pagination. */
export function RelatedTemplateList({
  items,
  pending,
  failure,
  retry,
}: {
  items: Template[]
  pending: boolean
  failure?: ShowcaseLoadFailure
  retry: () => void
}) {
  if (failure) return <ShowcaseLoadError failure={failure} onRetry={retry} />
  return (
    <div className="showcase-related-grid">
      <TemplateList
        items={items}
        showCount={false}
        total={items.length}
        listKey="related"
        pending={pending}
        showSkeleton={pending}
        hasDisplay={!pending}
        standalone
        eager={false}
      />
    </div>
  )
}
