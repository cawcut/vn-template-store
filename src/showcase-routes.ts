import {
  explicitLocaleFromPath,
  stripLocalePrefix,
  stripMarketPrefix,
} from "./showcase-locales.js";

export function isShowcasePath(path: string): boolean {
  const route = stripLocalePrefix(path);
  return (
    route === "/" ||
    route === "/about" ||
    route === "/how-to-use" ||
    /^\/search\/?$/.test(route) ||
    /^\/(?:category|collection|detail|tag|page|templates|template|hot-key|collections)(?:\/|$)/.test(
      route,
    )
  );
}

export function legacyShowcasePath(pathname: string): string {
  const numeric = pathname.match(/^\/templates\/(\d+)\/?$/);
  if (numeric) return "/template/" + numeric[1];
  const path = pathname.replace(/^\/templates(?=\/|$)/, "") || "/";
  return path
    .replace(/^\/collections\/(?=[^/])/, "/collection/")
    .replace(/^\/hot-key\//, "/tag/")
    .replace(/^\/detail\//, "/template/");
}

export function withoutLegacyShowcasePrefix(pathname: string): string {
  const locale = explicitLocaleFromPath(pathname);
  const path = stripLocalePrefix(pathname);
  return (locale ? "/" + locale : "") + legacyShowcasePath(path);
}

export function showcasePagePath(base: string, page: string | number): string {
  return String(page) === "1"
    ? base
    : `${base === "/" ? "" : base}/page/${page}`;
}

export const collectionsPath = "/collections";

export function encodeTopicSegment(name: string) {
  // Browsers normalize bare dot segments. A literal semicolon distinguishes
  // these names from ordinary names containing a semicolon, which is encoded.
  return name === "." || name === ".." ? `${name};` : encodeURIComponent(name);
}

export const collectionPath = (key: string | number) =>
  `/collection/${encodeTopicSegment(String(key))}`;

export const isLegacyCollectionId = (segment: string) => /^\d+$/.test(segment);

export function namedCollectionPath(
  name: string,
  search = new URLSearchParams(),
) {
  const params = new URLSearchParams(search);
  if (isLegacyCollectionId(name)) params.set("by", "name");
  else params.delete("by");
  return collectionPath(name) + (params.size ? `?${params}` : "");
}

// Read the original URL segment so encoded slashes and literal percent escapes
// stay distinct when React Router matches a topic route.
export function topicNameFromPath(pathname: string) {
  const segment =
    pathname
      .replace(/\/page\/[^/]+\/?$/, "")
      .replace(/\/+$/, "")
      .split("/")
      .at(-1) ?? "";
  if (segment === ".;" || segment === "..;") return segment.slice(0, -1);
  try {
    return decodeURIComponent(segment);
  } catch {
    return segment;
  }
}

export function templatePath(id: string | number, title = "template") {
  const slug =
    title
      .normalize("NFKC")
      .toLowerCase()
      .replace(/[^\p{L}\p{N}]+/gu, "-")
      .replace(/^-|-$/g, "") || "template";
  return `/template/${encodeURIComponent(slug)}/${encodeURIComponent(id)}`;
}

export const tagPath = (tag: string) =>
  `/tag/${encodeTopicSegment(tag.trim().replace(/^#+/, ""))}`;

/** Compact, stable sharing URL; the server resolves its canonical detail page. */
export const templateShortPath = (id: string | number) => `/template/${id}`;
export const slugify = (value: string) =>
  value
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, "-")
    .replace(/^-|-$/g, "") || "template";

export const TEMPLATE_SLUG_MAX_LENGTH = 160;

export function normalizeTemplateSlug(value: string) {
  return value.trim().normalize("NFKC").toLowerCase();
}

export function isTemplateSlug(value: string) {
  return (
    [...value].length <= TEMPLATE_SLUG_MAX_LENGTH &&
    /^[\p{L}\p{N}]+(?:-[\p{L}\p{N}]+)*$/u.test(value)
  );
}

export function matchesTemplateDetailPath(pathname: string, canonical: string) {
  return (
    stripLocalePrefix(stripMarketPrefix(pathname))
      .replace(/\/+$/, "")
      .replace(/%[0-9a-f]{2}/gi, (escape) => escape.toUpperCase()) === canonical
  );
}
