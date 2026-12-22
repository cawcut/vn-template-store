/** Shared by the editor preview and static publisher; no separate SEO fields. */
export function contentSeo(input: {
  name: string;
  description?: string;
  image?: string;
  storeName: string;
  storeDescription?: string;
  storeLogo?: string;
  page?: number;
}) {
  const clean = (value = "") =>
    value
      .replace(/<[^>]*>/g, " ")
      .replace(/\s+/g, " ")
      .trim();
  const name = clean(input.name);
  const store = clean(input.storeName) || "VN Template Store";
  const title = [name, store]
    .filter((value, index, all) => value && all.indexOf(value) === index)
    .join(" – ");
  return {
    title: title + ((input.page ?? 1) > 1 ? ` – Page ${input.page}` : ""),
    description:
      clean(input.description) ||
      clean(input.storeDescription) ||
      `Browse ${name || "video templates"} in ${store}.`,
    image: input.image || input.storeLogo || "",
  };
}
