export const TEMPLATE_SORT_COLUMNS = {
  title: 'unicode_lower(t.title)',
  category: "COALESCE((SELECT unicode_lower(c.name) FROM category c WHERE c.id = t.category_id), '')",
  status: 't.status',
  created_at: 't.created_at',
} as const;
export type TemplateSort = { sortBy?: keyof typeof TEMPLATE_SORT_COLUMNS; sortDirection?: 'asc' | 'desc' };
export function parseTemplateSort(query: { sort_by?: unknown; sort_direction?: unknown }): TemplateSort | null {
  if (query.sort_by !== undefined && (typeof query.sort_by !== 'string' || !Object.hasOwn(TEMPLATE_SORT_COLUMNS, query.sort_by))) return null;
  if (query.sort_direction !== undefined && query.sort_direction !== 'asc' && query.sort_direction !== 'desc') return null;
  return { sortBy: query.sort_by as TemplateSort['sortBy'], sortDirection: (query.sort_direction as TemplateSort['sortDirection']) ?? 'desc' };
}
export function templateOrder(sort: TemplateSort, fallback: string) {
  if (!sort.sortBy) return fallback;
  return `${TEMPLATE_SORT_COLUMNS[sort.sortBy]} ${sort.sortDirection === 'asc' ? 'ASC' : 'DESC'}, t.id DESC`;
}
