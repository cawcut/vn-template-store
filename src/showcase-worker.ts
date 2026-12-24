import { showcaseTitle } from "./showcase-title.js";
import {
  showcaseLocales,
  localizedPath,
  stripLocalePrefix,
  type Locale,
} from "./showcase-locales.js";
import { withoutLegacyShowcasePrefix } from "./showcase-routes.js";
import { getSettings } from "./settings.js";
import { contentSeo } from "./content-seo.js";
import { gzipSync, gunzipSync } from "node:zlib";
import { existsSync, renameSync } from "node:fs";
import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile, rm } from "node:fs/promises";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { openDatabase } from "./db.js";
import type { Config } from "./config.js";
import { snapshotPages } from "./showcase-snapshot.js";
import { escapeHtml, safeJson, stableSlug } from "./showcase-paths.js";
import { showcaseBuildHash, withAssetBase, withStoreAnalytics, withStoreIcon } from "./showcase-build.js";

export interface PublishedManifest {
  siteLanguage?: Locale;
  publisher?: string;
  generatedAt?: number;
  cacheEpoch?: number;
  navEpoch?: number;
  version: string;
  revision: number;
  removal?: number;
  build?: string;
  encoding?: "gzip";
  pages: Record<string, { file: string; title: string; contentHash?: string }>;
  metrics?: { rendered: number; reused: number; peakRss: number };
}
process.once(
  "message",
  async (input: {
    config: Config;
    webDir: string;
    revision: number;
    removal: number;
    cacheEpoch: number;
    navEpoch: number;
    owner: string;
  }) => {
    const { config, webDir, revision } = input;
    const db = openDatabase(config.dataDir);
    const version = `${revision}-${Date.now()}`;
    const root = path.join(config.dataDir, "showcase");
    const target = path.join(root, version);
    try {
      await mkdir(target, { recursive: true });
      const { render, formatMessage } = await import(
        pathToFileURL(path.join(webDir, "../dist-ssr/entry-server.js")).href
      );
      const shell = await readFile(path.join(webDir, "index.html"), "utf8");
      const build = showcaseBuildHash(
        shell,
        await readFile(path.join(webDir, "../dist-ssr/entry-server.js")),
        config,
      );
      const manifest: PublishedManifest = {
        build,
        publisher: input.owner,
        generatedAt: Date.now(),
        cacheEpoch: input.cacheEpoch,
        navEpoch: input.navEpoch,
        version,
        revision,
        removal: input.removal,
        encoding: "gzip",
        pages: {},
      };
      const base = config.showcasePublicUrl ?? config.publicUrl;
      const market = config.showcasePublicUrl ? new URL(base).pathname.replace(/\/$/, "") : "";
      const storefrontShell = withStoreAnalytics(withAssetBase(shell, market), config.gtmContainerId, config.gaMeasurementId);
      let previous: PublishedManifest | undefined;
      try {
        previous = JSON.parse(
          await readFile(path.join(root, "manifest.json"), "utf8"),
        );
        if (previous && !existsSync(path.join(root, previous.version)))
          previous = undefined;
      } catch {
        /* Initial build. */
      }
      const metrics = {
        rendered: 0,
        reused: 0,
        peakRss: process.memoryUsage().rss,
      };
      manifest.metrics = metrics;
      const locations: string[] = [];
      const { pages, siteLanguage } = db.transaction(() => {
        // Seed previously published Tag routes when upgrading from snapshots without history.
        for (const url of Object.keys(previous?.pages ?? {})) {
          const segment = withoutLegacyShowcasePrefix(url).match(/^\/tag\/([^/]+)$/)?.[1];
          if (!segment) continue;
          const name =
            segment === ".;" || segment === "..;"
              ? segment.slice(0, -1)
              : decodeURIComponent(segment);
          stableSlug(db, "tag", name, name);
        }
        manifest.revision = (
          db
            .prepare("SELECT version FROM showcase_revision WHERE id=1")
            .get() as { version: number }
        ).version;
        return {
          pages: Array.from(snapshotPages(db, config, version)),
          siteLanguage: getSettings(db).siteLanguage,
        };
      })();
      manifest.siteLanguage = siteLanguage;
      // Keep existing pagination URLs for topics that have become empty.
      for (const previousUrl of Object.keys(previous?.pages ?? {})) {
        const url = withoutLegacyShowcasePrefix(previousUrl);
        const match = url.match(
          /^(\/(?:collection|tag)\/[^/]+)\/page\/(\d+)$/,
        );
        if (!match || pages.some((page) => page.url === url)) continue;
        const firstPage = pages.find((page) => page.url === match[1]);
        const list = (firstPage?.data as Record<string, unknown> | undefined)
          ?.list as { total: number; key: string } | undefined;
        if (!firstPage || list?.total !== 0) continue;
        pages.push({
          ...firstPage,
          url,
          data: {
            ...firstPage.data,
            list: {
              ...list,
              page: Number(match[2]),
              key: list.key.replace(/&view_page=1$/, "&view_page=" + match[2]),
            },
          },
        } as typeof firstPage);
      }
      const translatedPages = pages.flatMap((page) => [
        { ...page, locale: siteLanguage, data: { ...page.data } },
        ...showcaseLocales.map((locale) => ({
          ...page,
          locale,
          url: localizedPath(page.url, locale),
          data: { ...page.data },
        })),
      ]);
      for (const page of translatedPages) {
        const { locale } = page;
        const unprefixedPath = stripLocalePrefix(page.url);
        const canonicalPath = locale === siteLanguage
          ? unprefixedPath
          : localizedPath(unprefixedPath, locale);
        const file = createHash("sha256").update(page.url).digest("hex");
        const store = (
          page.data.resources as {
            store: { store_name: string; description?: string; logo?: string };
          }
        ).store;
        const informationScope = unprefixedPath === "/about" ? "about" : unprefixedPath === "/how-to-use" ? "guide" : undefined;
        if (informationScope) {
          page.title = formatMessage("showcase", `showcase.${informationScope}.heading`, undefined, locale);
          page.description = formatMessage("showcase", `showcase.${informationScope}.seoDescription`, undefined, locale);
        }
        const { description, image } = contentSeo({
          name: unprefixedPath === "/" ? "" : page.title,
          description: page.description,
          image: page.image,
          storeName: store.store_name,
          storeDescription: store.description,
          storeLogo: store.logo,
          page: (page.data as { list?: { page?: number } }).list?.page,
        });
        const title = showcaseTitle(unprefixedPath === "/" ? undefined : page.title, undefined, store.store_name);
        const url = base + canonicalPath;
        const list = (page.data as Record<string, unknown>).list as
          | { total: number }
          | undefined;
        const indexable = !(
          list?.total === 0 && /\/(collection|tag)\//.test(page.url)
        );
        Object.assign(page.data, {
          locale,
          meta: {
            path: page.url,
            title,
            description,
            image,
            canonical: url,
            indexable,
          },
        });
        const alternates =
          showcaseLocales
            .map(
              (code) =>
                `<link rel="alternate" hreflang="${code}" href="${escapeHtml(base + (code === siteLanguage ? unprefixedPath : localizedPath(page.url, code)))}">`,
            )
            .join("") +
          `<link rel="alternate" hreflang="x-default" href="${escapeHtml(base + unprefixedPath)}">`;
        const head = `${alternates}${!indexable ? '<meta name="robots" content="noindex,follow">' : ""}<meta name="description" content="${escapeHtml(description)}"><link rel="canonical" href="${escapeHtml(url)}"><meta property="og:title" content="${escapeHtml(title)}"><meta property="og:description" content="${escapeHtml(description)}"><meta property="og:url" content="${escapeHtml(url)}"><meta property="og:type" content="website">${image ? `<meta property="og:image" content="${escapeHtml(image)}">` : ""}<meta name="twitter:card" content="summary_large_image">`;
        const breadcrumb = {
          "@context": "https://schema.org",
          "@type": "BreadcrumbList",
          itemListElement: [
            {
              "@type": "ListItem",
              position: 1,
              name: "Templates",
              item: base + (locale === siteLanguage ? "/" : localizedPath("/", locale)),
            },
            {
              "@type": "ListItem",
              position: 2,
              name: page.title,
              item: url,
            },
          ],
        };
        const contentHash = createHash("sha256")
          .update(build)
          .update(safeJson({ ...page.data, version: undefined }))
          .digest("hex");
        const old = previous?.pages[page.url];
        let html: string;
        if (old?.contentHash === contentHash && previous) {
          const bytes = await readFile(
            path.join(
              root,
              previous.version,
              old.file + ".html" + (previous.encoding === "gzip" ? ".gz" : ""),
            ),
          );
          const original =
            previous.encoding === "gzip"
              ? gunzipSync(bytes).toString()
              : bytes.toString();
          html = original.replace(
            /(<script id="showcase-data" type="application\/json">)[\s\S]*?(<\/script>)/,
            (_all, start, end) => start + safeJson(page.data) + end,
          );
          metrics.reused++;
        } else {
          html = withStoreIcon(
            storefrontShell,
            (page.data.resources.store as { logo?: string }).logo,
          )
            .replace(/<html lang="[^"]*"/, `<html lang="${locale}"`)
            .replace(
              /<title>.*?<\/title>/s,
              `<title>${escapeHtml(title)}</title>${head}<script type="application/ld+json">${safeJson(breadcrumb)}</script>`,
            )
            .replace(
              '<div id="root"></div>',
              `<div id="root">${render(market + page.url, page.data)}</div><script id="showcase-data" type="application/json">${safeJson(page.data)}</script>`,
            );
          metrics.rendered++;
        }
        metrics.peakRss = Math.max(metrics.peakRss, process.memoryUsage().rss);
        await writeFile(path.join(target, `${file}.html.gz`), gzipSync(html));
        await writeFile(
          path.join(target, `${file}.json.gz`),
          gzipSync(safeJson(page.data)),
        );
        manifest.pages[page.url] = { file, title, contentHash };
        if (indexable && page.url === canonicalPath)
          locations.push(`<url><loc>${escapeHtml(url)}</loc></url>`);
      }
      await writeFile(
        path.join(target, "sitemap.xml"),
        `<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${locations.join("")}</urlset>`,
      );
      await writeFile(path.join(target, "manifest.json"), safeJson(manifest));
      await writeFile(
        path.join(root, `manifest.${version}.next.json`),
        safeJson(manifest),
      );
      db.transaction(() => {
        const lock = db
          .prepare("SELECT owner, lease_until FROM showcase_cache WHERE id=1")
          .get() as { owner: string; lease_until: number };
        if (lock.owner !== input.owner || lock.lease_until < Date.now())
          throw new Error("Publication lease expired");
        renameSync(
          path.join(root, `manifest.${version}.next.json`),
          path.join(root, "manifest.json"),
        );
      })();
      await new Promise<void>((resolve, reject) => {
        if (!process.send) return resolve();
        process.send({ ok: true }, (error) =>
          error ? reject(error) : resolve(),
        );
      });
    } catch (error) {
      await rm(target, { recursive: true, force: true });
      process.send?.({
        ok: false,
        error: error instanceof Error ? error.message : String(error),
      });
    } finally {
      db.close();
      process.disconnect();
    }
  },
);
