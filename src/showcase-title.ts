/** Order the most specific route context first, with the store identity last. */
export function showcaseTitle(
  template: string | undefined,
  topic: string | undefined,
  store?: string,
) {
  return [template?.trim(), topic?.trim(), store?.trim() || "VN Template Store"]
    .filter(Boolean)
    .join(" - ");
}
