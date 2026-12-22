import { ShowcasePage } from '../../../components/ShowcasePage'
import { ShowcaseNotFound } from '../../../components/ShowcaseNotFound'
import { useT } from '../../../i18n/runtime'
import { SkeletonBlock, SkeletonLoader } from '../../../components/Skeleton'
import { TemplateBrowser } from '../templates/list/TemplateBrowser'
import { useShowcase } from '../layout/ShowcaseContext'
import { ShowcaseLoadError } from '../shared/ShowcaseLoadError'
import { TopicHeader } from '../shared/TopicHeader'

export function CategoryDetailPage() {
  const tr = useT()
  const { categorySlug, categories } = useShowcase()
  const category = categories.data?.items.find(
    (item) => item.slug === categorySlug
  )
  if (!category && categories.data && !categories.error)
    return <ShowcaseNotFound />
  if (!category) {
    return (
      <ShowcasePage className="showcase-category-page">
        {categories.error ? (
          <ShowcaseLoadError
            failure={categories.error}
            onRetry={categories.retry}
          />
        ) : !categories.data ? (
          <SkeletonLoader
            height="auto"
            aria-label={tr('showcase.text.loadingTemplates')}
          >
            <SkeletonBlock height="200px" />
          </SkeletonLoader>
        ) : null}
      </ShowcasePage>
    )
  }
  return (
    <TemplateBrowser
      categoryId={String(category.id)}
      beforeList={
        <TopicHeader name={category.name} seed={`category:${category.id}`} />
      }
    />
  )
}
