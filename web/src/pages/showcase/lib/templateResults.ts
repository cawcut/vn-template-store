import { translate as tr } from '../../../i18n/runtime'
import type { Template, TemplatePage } from '../../../api/showcase.js'

export interface TemplateListResult {
  key: string
  page: number
  items: Template[]
  total: number
  hasMore: boolean
}
export type TemplateResultCache = Map<string, TemplateListResult>

// Revalidate a restored list through its last loaded page. Loading the next
// page only requests that page, so ordinary pagination remains incremental.
export async function fetchTemplateResult(
  key: string,
  page: number,
  cached: TemplateListResult | undefined,
  fetchPage: (page: number) => Promise<TemplatePage>
): Promise<TemplateListResult> {
  if (cached && page <= cached.page) return cached
  const append = cached !== undefined && page > cached.page
  const pages = append
    ? [page]
    : Array.from({ length: page }, (_, index) => index + 1)
  const responses = await Promise.all(pages.map(fetchPage))
  for (const data of responses) {
    if (
      !Array.isArray(data?.items) ||
      !Number.isSafeInteger(data.total) ||
      data.total < 0
    )
      throw new Error(
        tr('common.error.templateResponse.invalidTemplateResponse')
      )
  }
  const last = responses[responses.length - 1]
  const combined = [
    ...(append ? cached.items : []),
    ...responses.flatMap((data) => data.items),
  ]
  const items = [...new Map(combined.map((item) => [item.id, item])).values()]
  return {
    key,
    page,
    items,
    total: last.total,
    hasMore: last.items.length > 0 && items.length < last.total,
  }
}
