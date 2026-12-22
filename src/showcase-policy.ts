/** Shared public-list and recommendation contract for snapshots and the browser. */
export const TEMPLATE_PAGE_SIZE = 24;
export const RELATED_TEMPLATE_LIMIT = 25;
export const RELATED_TEMPLATE_FETCH_SIZE = RELATED_TEMPLATE_LIMIT + 1;
export const relatedTemplatesResourcePath = (categoryId: number | string) =>
  `templates?category_id=${categoryId}&page=1&page_size=${RELATED_TEMPLATE_FETCH_SIZE}`;
