import {
  TEMPLATE_PAGE_SIZE,
  RELATED_TEMPLATE_FETCH_SIZE,
  relatedTemplatesResourcePath,
} from "./showcase-policy.js";
import type Database from "better-sqlite3";
import { showcasePagePath } from "./showcase-routes.js";
import type { Config } from "./config.js";
import { listPublicCategories, listCategoriesForAdmin } from "./categories.js";
import {
  listPublicCollections,
  listShowcaseCollections,
} from "./collections.js";
import { getSettings } from "./settings.js";
import {
  listListedTemplates,
  searchListedTemplates,
  countListedTemplates,
  countSearchedTemplates,
} from "./templates.js";
import {
  toPublicCollection,
  toTemplateDetail,
  toTemplateSummary,
} from "./showcase.js";
import {
  detailPath,
  stableSlug,
  encodeTopicSegment,
} from "./showcase-paths.js";
import { getPresentation } from "./showcase-presentation.js";

export function* snapshotPages(
  db: Database.Database,
  config: Config,
  version: string,
) {
  const presentation = getPresentation(db);
  const settings = getSettings(db);
  const store = {
    store_name: settings.storeName,
    site_language: settings.siteLanguage,
    ...presentation,
    seo: undefined,
  };
  const categories = listPublicCategories(db).map((row) => ({
    id: row.id,
    name: row.name,
    icon: row.icon,
    slug: stableSlug(db, "category", row.id, row.name),
  }));
  const collectionRows = listShowcaseCollections(db);
  const collections = listPublicCollections(db, {}).map((row) => ({
    ...toPublicCollection(row, config),
    slug: stableSlug(db, "collection", row.id, row.name),
  }));
  const resources: Record<string, unknown> = {
    store,
    categories: { items: categories },
    collections: { items: collections },
  };
  const summary = (row: Parameters<typeof toTemplateSummary>[0]) => ({
    ...toTemplateSummary(row, config),
    path: detailPath(row.id, stableSlug(db, "template", row.id, row.title)),
  });
  const make = (
    url: string,
    title: string,
    data: Record<string, unknown>,
    key: string,
    description = "",
    image = "",
  ) => ({
    url,
    title,
    description,
    image,
    data: { version, resources, ...data },
    // Legacy SEO overrides are retained in storage, but content is authoritative.
  });
  yield make(
    "/how-to-use",
    "How to Use",
    {},
    "how-to-use",
    "Learn how to open VN templates and find answers to common questions.",
    store.logo,
  );
  yield make(
    "/about",
    "About This Store",
    {},
    "about",
    store.description,
    store.logo,
  );
  yield make(
    "/collections",
    "Collections",
    {},
    "collections",
    store.description,
    store.logo,
  );
  function* list(
    base: string,
    title: string,
    filter: {
      categoryId?: number;
      collection?: (typeof collectionRows)[number];
      tag?: string;
    } = {},
    key = "",
    description = "",
    image = "",
  ) {
    const search = filter.tag ? { tag: filter.tag } : undefined;
    const unavailable = filter.collection?.unavailable === true;
    const total = unavailable
      ? 0
      : search
        ? countSearchedTemplates(db, search)
        : countListedTemplates(db, filter);
    const collection = filter.collection;
    const slug = collection
      ? stableSlug(db, "collection", collection.id, collection.name)
      : undefined;
    const collectionData = collection
      ? {
          ...toPublicCollection(collection, config),
          slug,
          ...(unavailable
            ? {
                name: slug,
                description: "",
                long_description: "",
                banner_url: "",
                cover_url: "",
                featured: false,
                template_count: 0,
              }
            : {}),
        }
      : undefined;
    const extra = collection
      ? {
          [`collections/by-name?${new URLSearchParams({ name: slug! })}`]:
            collectionData,
          [`collections/${collection.id}`]: collectionData,
        }
      : {};
    for (
      let page = 1;
      page <= Math.max(1, Math.ceil(total / TEMPLATE_PAGE_SIZE));
      page++
    ) {
      const items = (
        unavailable
          ? []
          : search
            ? searchListedTemplates(
                db,
                search,
                (page - 1) * TEMPLATE_PAGE_SIZE,
                TEMPLATE_PAGE_SIZE,
              )
            : listListedTemplates(
                db,
                filter,
                (page - 1) * TEMPLATE_PAGE_SIZE,
                TEMPLATE_PAGE_SIZE,
              )
      ).map(summary);
      const params = new URLSearchParams();
      if (filter.tag) params.set("tag", filter.tag);
      if (filter.categoryId)
        params.set("category_id", String(filter.categoryId));
      if (filter.collection)
        params.set("collection_id", String(filter.collection.id));
      const numbered = Boolean(
        filter.collection || filter.tag || filter.categoryId,
      );
      const listKey =
        params.toString() + (numbered ? `&view_page=${page}` : "");
      const url = showcasePagePath(base, page);
      yield make(
        url,
        title,
        {
          resources: {
            ...resources,
            ...extra,
            ...(filter.categoryId
              ? {
                  currentCategory: listCategoriesForAdmin(db).find(
                    (row) => row.id === filter.categoryId,
                  ),
                }
              : {}),
          },
          list: {
            key: listKey,
            page,
            items,
            total,
            hasMore: !numbered && page * TEMPLATE_PAGE_SIZE < total,
          },
        },
        key,
        description,
        image,
      );
    }
  }
  yield* list("/", "Templates", {}, "templates", store.description, store.logo);
  for (const category of listCategoriesForAdmin(db).filter(
    (row) => row.visible === 1,
  )) {
    const slug = stableSlug(db, "category", category.id, category.name);
    yield* list(
      `/category/${encodeURIComponent(slug)}`,
      category.name,
      { categoryId: category.id },
      `category:${category.id}`,
    );
  }
  for (const row of collectionRows) {
    const slug = stableSlug(db, "collection", row.id, row.name);
    yield* list(
      `/collection/${encodeURIComponent(slug)}`,
      row.unavailable ? slug : row.name,
      { collection: row },
      `collection:${row.id}`,
      row.unavailable ? "" : row.description,
      collections.find((item) => item.id === row.id)?.banner_url,
    );
  }
  const tags = db
    .prepare(
      "SELECT DISTINCT ltrim(trim(j.value),'#') AS name FROM template t,json_each(t.tags) j WHERE t.status='listed' AND t.deleted_at IS NULL AND length(ltrim(trim(j.value),'#'))>0",
    )
    .all() as { name: string }[];
  const knownTags = db
    .prepare("SELECT resource_key AS name FROM showcase_slug WHERE kind='tag'")
    .all() as { name: string }[];
  for (const name of new Set([...tags, ...knownTags].map((tag) => tag.name))) {
    stableSlug(db, "tag", name, name);
    yield* list(
      `/tag/${encodeTopicSegment(name)}`,
      name,
      { tag: name },
      `tag:${name}`,
    );
  }
  const total = countListedTemplates(db, {});
  for (let offset = 0; offset < total; offset += 100) {
    for (const row of listListedTemplates(db, {}, offset, 100)) {
      const detail = { ...toTemplateDetail(row, config), ...summary(row) };
      yield make(
        detail.path,
        row.title,
        {
          detail,
          resources: {
            ...resources,
            ...(categories.some(
              (category) => category.id === detail.category_id,
            )
              ? {
                  [relatedTemplatesResourcePath(detail.category_id!)]: {
                    items: listListedTemplates(
                      db,
                      { categoryId: detail.category_id! },
                      0,
                      RELATED_TEMPLATE_FETCH_SIZE,
                    ).map(summary),
                  },
                }
              : {}),
          },
          list: {
            key: "",
            page: 1,
            items: listListedTemplates(db, {}, 0, TEMPLATE_PAGE_SIZE).map(
              summary,
            ),
            total,
            hasMore: total > TEMPLATE_PAGE_SIZE,
          },
        },
        `template:${row.id}`,
        row.description,
        detail.cover_url,
      );
    }
  }
}
