import { TEMPLATE_PAGE_SIZE } from "./showcase-policy.js";
export interface Paging {
  page: number;
  pageSize: number;
  offset: number;
}

const DEFAULT_PAGE_SIZE = TEMPLATE_PAGE_SIZE;
const MAX_PAGE_SIZE = 100;

// page is 1-based. Missing or invalid values fall back to the defaults;
// page_size is capped so one request cannot pull the whole store.
export function parsePaging(
  query: { page?: string; page_size?: string },
  maxPageSize = MAX_PAGE_SIZE,
): Paging {
  const page = Number(query.page);
  const pageSize = Number(query.page_size);
  const safePage = Number.isInteger(page) && page >= 1 ? page : 1;
  const safeSize =
    Number.isInteger(pageSize) && pageSize >= 1
      ? Math.min(pageSize, maxPageSize)
      : DEFAULT_PAGE_SIZE;
  return {
    page: safePage,
    pageSize: safeSize,
    offset: (safePage - 1) * safeSize,
  };
}
