import type { TemplatePage, TemplateDetail } from '../../../api/showcase'
import {
  RELATED_TEMPLATE_LIMIT,
  relatedTemplatesResourcePath,
} from '../../../../../src/showcase-policy'
import { useCategories } from './useCategories'
import { usePublicResource } from './usePublicResource'
export function useRelatedTemplates(detail?: TemplateDetail) {
  const categories = useCategories()
  const category = categories.data?.items.find(
    (item) => item.id === detail?.category_id
  )
  const related = usePublicResource<TemplatePage>(
    category ? relatedTemplatesResourcePath(category.id) : null
  )
  const items =
    related.data?.items
      .filter((item) => item.id !== detail?.id)
      .slice(0, RELATED_TEMPLATE_LIMIT) ?? []
  return { category, related, items }
}
