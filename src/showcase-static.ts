import {
  explicitLocaleFromPath,
  showcaseLocales,
  localePrefix,
} from "./showcase-locales.js";
import {
  isShowcasePath,
  legacyShowcasePath,
  matchesTemplateDetailPath,
  showcasePagePath,
} from "./showcase-routes.js";
import { getPresentation } from "./showcase-presentation.js";
import { getSettings } from "./settings.js";
import { randomUUID, timingSafeEqual } from "node:crypto";
import { pruneSnapshots } from "./showcase-retention.js";
import {
  showcaseBuildHash,
  withAssetBase,
  withStoreAnalytics,
  withStoreIcon,
} from "./showcase-build.js";
import { gunzipSync } from "node:zlib";
import { fork, type ChildProcess } from "node:child_process";
import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import type { FastifyInstance } from "fastify";
import type { StoreContext } from "./context.js";
import type { PublishedManifest } from "./showcase-worker.js";
import {
  escapeHtml,
  safeJson,
  detailPath,
  stableSlug,
  encodeTopicSegment,
} from "./showcase-paths.js";
import { getListedTemplateById } from "./templates.js";
import { listPublicCategories } from "./categories.js";
import {
  listPublicCollections,
  listCollectionsForAdmin,
} from "./collections.js";

export async function registerShowcaseStatic(
  app: FastifyInstance,
  context: StoreContext,
  webDir: string,
) {
  const { db, config } = context;
  const base = config.showcasePublicUrl ?? config.publicUrl;
  const market = config.showcasePublicUrl
    ? new URL(base).pathname.replace(/\/$/, "")
    : "";
  const storefrontShell = async () =>
    withStoreAnalytics(
      withAssetBase(
        await readFile(path.join(webDir, "index.html"), "utf8"),
        market,
      ),
      config.gtmContainerId,
      config.gaMeasurementId,
    );
  async function unavailablePage(pagePath: string) {
    const { seo: _seo, ...presentation } = getPresentation(db);
    const settings = getSettings(db);
    const data = {
      version: "",
      unavailable: true,
      locale: explicitLocaleFromPath(pagePath) ?? settings.siteLanguage,
      resources: {
        store: {
          ...presentation,
          store_name: settings.storeName,
          site_language: settings.siteLanguage,
        },
      },
      meta: {
        path: pagePath,
        title: settings.storeName,
        description: "",
        image: "",
        canonical: base + pagePath,
        indexable: false,
      },
    };
    const shell = withStoreIcon(await storefrontShell(), presentation.logo);
    let content = "";
    try {
      const { render } = await import(
        pathToFileURL(path.join(webDir, "../dist-ssr/entry-server.js")).href +
          "?build=" +
          currentBuild
      );
      content = render(market + pagePath, data);
    } catch (error) {
      app.log.error(error);
    }
    return shell
      .replace(/<html\b[^>]*>/i, `<html lang="${data.locale}">`)
      .replace(
        "</head>",
        '<meta name="robots" content="noindex,follow"></head>',
      )
      .replace(
        '<div id="root"></div>',
        `<div id="root">${content}</div><script id="showcase-data" type="application/json">${safeJson(data)}</script>`,
      );
  }
  const root = path.join(config.dataDir, "showcase");
  const available = existsSync(
    path.join(webDir, "../dist-ssr/entry-server.js"),
  );
  let currentBuild = "";
  async function refreshBuild() {
    if (available)
      currentBuild = showcaseBuildHash(
        await readFile(path.join(webDir, "index.html")),
        await readFile(path.join(webDir, "../dist-ssr/entry-server.js")),
        config,
      );
  }
  await refreshBuild();
  let manifest: PublishedManifest | undefined;
  let running: Promise<void> | undefined;
  let child: ChildProcess | undefined;
  let failure = "";
  let closed = false;
  const ttl = config.showcase?.revalidateMs ?? 3_600_000;
  const sharedCache = () =>
    db
      .prepare(
        "SELECT epoch, nav_epoch, owner, lease_until, last_error, retry_after, retry_count FROM showcase_cache WHERE id=1",
      )
      .get() as {
      epoch: number;
      nav_epoch: number;
      last_error: string | null;
      retry_after: number;
      retry_count: number;
      owner: string | null;
      lease_until: number;
    };
  const invalidate = (scope = "templates") => {
    const column = scope === "nav" ? "nav_epoch" : "epoch";
    db.prepare(
      `UPDATE showcase_cache SET ${column}=${column}+1, retry_after=0, retry_count=0, last_error=NULL WHERE id=1`,
    ).run();
    if (scope === "all")
      db.prepare(
        "UPDATE showcase_cache SET nav_epoch=nav_epoch+1 WHERE id=1",
      ).run();
  };
  async function loadManifest() {
    try {
      manifest = JSON.parse(
        await readFile(path.join(root, "manifest.json"), "utf8"),
      );
    } catch (error) {
      if (!manifest) return;
      app.log.warn(error);
    }
  }
  try {
    manifest = JSON.parse(
      await readFile(path.join(root, "manifest.json"), "utf8"),
    );
  } catch {
    /* First publish. */
  }
  const lastGood = new Map<string, Buffer>();
  async function artifact(
    version: PublishedManifest,
    file: string,
    extension: string,
    acceptsGzip = false,
  ) {
    const compressed = version.encoding === "gzip";
    const key = `${version.version}/${file}.${extension}`;
    let bytes: Buffer;
    try {
      bytes = await readFile(
        path.join(
          root,
          version.version,
          file + "." + extension + (compressed ? ".gz" : ""),
        ),
      );
      lastGood.delete(key);
      lastGood.set(key, bytes);
      if (lastGood.size > 3000) lastGood.delete(lastGood.keys().next().value!);
    } catch (error) {
      const previous = lastGood.get(key);
      if (!previous) throw error;
      bytes = previous;
    }
    return compressed && !acceptsGzip ? gunzipSync(bytes) : bytes;
  }

  const revision = () =>
    (
      db.prepare("SELECT version FROM showcase_revision WHERE id=1").get() as {
        version: number;
      }
    ).version;
  const removal = () =>
    (
      db.prepare("SELECT removal FROM showcase_revision WHERE id=1").get() as {
        removal: number;
      }
    ).removal;
  const safe = (value: PublishedManifest | undefined) =>
    Boolean(value && value.build === currentBuild);
  const usesCurrentSiteLanguage = () =>
    manifest?.siteLanguage === getSettings(db).siteLanguage;
  async function ensureAvailable(requireCurrentSiteLanguage = false) {
    await refreshBuild();
    await loadManifest();
    if (manifest && !existsSync(path.join(root, manifest.version)))
      manifest = undefined;
    if (
      safe(manifest) &&
      (!requireCurrentSiteLanguage || usesCurrentSiteLanguage())
    ) {
      const state = sharedCache();
      if (
        manifest?.cacheEpoch === state.epoch &&
        manifest?.navEpoch === state.nav_epoch &&
        Date.now() - (manifest?.generatedAt ?? 0) >= ttl
      )
        void generate().catch((error) => app.log.error(error));
      return;
    }
    const wasPublishing = running !== undefined;
    await generate();
    // A publication already underway may have read the previous language.
    if (
      wasPublishing &&
      requireCurrentSiteLanguage &&
      !usesCurrentSiteLanguage()
    )
      await generate();
  }
  async function generate() {
    if (
      !available ||
      closed ||
      (manifest?.build === currentBuild &&
        usesCurrentSiteLanguage() &&
        manifest?.cacheEpoch === sharedCache().epoch &&
        manifest?.navEpoch === sharedCache().nav_epoch &&
        Date.now() - (manifest?.generatedAt ?? 0) < ttl)
    )
      return;
    if (running) return running;
    const owner = randomUUID();
    const acquired = db
      .prepare(
        "UPDATE showcase_cache SET owner=?, lease_until=?, last_error=NULL WHERE id=1 AND (owner IS NULL OR lease_until < ?) AND retry_after <= ?",
      )
      .run(owner, Date.now() + 30_000, Date.now(), Date.now());
    if (!acquired.changes) return;
    const heartbeat = setInterval(() => {
      db.prepare(
        "UPDATE showcase_cache SET lease_until=? WHERE id=1 AND owner=?",
      ).run(Date.now() + 30_000, owner);
    }, 5_000);
    const requested = revision();
    const target = sharedCache();
    running = new Promise<void>((resolve) => {
      const filename = fileURLToPath(
        new URL("./showcase-worker.js", import.meta.url),
      );
      child = fork(
        existsSync(filename) ? filename : filename.replace(/\.js$/, ".ts"),
        [],
        {
          env: { ...process.env, NODE_ENV: "production" },
          execArgv: [
            ...process.execArgv.filter(
              (value) =>
                !value.includes("--watch") && !value.startsWith("--input-type"),
            ),
            ...(existsSync(filename) ? [] : ["--import", "tsx"]),
          ],
          stdio: ["ignore", "ignore", "pipe", "ipc"],
        },
      );
      child.stderr?.on("data", (data: Buffer) => {
        failure = String(data).slice(-4000);
      });
      child.once(
        "message",
        (result: {
          ok: boolean;
          manifest?: PublishedManifest;
          error?: string;
        }) => {
          if (result.ok) {
            failure = "";
          } else {
            failure = result.error || "Publish failed";
            app.log.error(failure);
          }
        },
      );
      child.once("error", (error) => {
        failure = error.message;
        resolve();
      });
      child.once("exit", async () => {
        try {
          const published = JSON.parse(
            await readFile(path.join(root, "manifest.json"), "utf8"),
          ) as PublishedManifest;
          if (published.publisher === owner) {
            manifest = published;
            failure = "";
          } else if (!failure)
            failure =
              "The generation process did not publish the requested revision.";
        } catch (error) {
          failure = error instanceof Error ? error.message : String(error);
        }
        resolve();
      });
      child.send({
        config,
        webDir,
        revision: requested,
        removal: removal(),
        cacheEpoch: target.epoch,
        navEpoch: target.nav_epoch,
        owner,
      });
    }).finally(async () => {
      try {
        if (manifest && !failure) {
          // Use the on-disk publication while holding the lease, since requests also reload manifest.
          const published = JSON.parse(
            await readFile(path.join(root, "manifest.json"), "utf8"),
          ) as PublishedManifest;
          const retained = await pruneSnapshots(
            root,
            published.version,
            config.showcase ?? {
              versions: 2,
              ageMs: 7 * 24 * 60 * 60 * 1000,
              bytes: 512 * 1024 * 1024,
            },
          );
          if (retained.exceedsBudget)
            app.log.warn(
              { bytes: retained.bytes },
              "Current snapshot exceeds the retention budget",
            );
        }
      } finally {
        clearInterval(heartbeat);
        const state = sharedCache();
        const currentFailure =
          state.epoch === target.epoch && state.nav_epoch === target.nav_epoch
            ? failure
            : "";
        const retryCount = currentFailure
          ? Math.min(state.retry_count + 1, 6)
          : 0;
        const retryAfter = currentFailure
          ? Date.now() + Math.min(30_000, 1000 * 2 ** (retryCount - 1))
          : 0;
        db.prepare(
          "UPDATE showcase_cache SET owner=NULL, lease_until=0, last_error=?, retry_after=?, retry_count=? WHERE id=1 AND owner=?",
        ).run(currentFailure || null, retryAfter, retryCount, owner);
        running = undefined;
        child = undefined;
      }
    });
    await running;
  }
  let observed = "";
  let changedAt = 0;
  let dirtySince = 0;
  let polling: Promise<void> | undefined;
  async function pollPublication() {
    if (closed || !available) return;
    await refreshBuild();
    await loadManifest();
    if (closed) return;
    if (manifest && !existsSync(path.join(root, manifest.version)))
      manifest = undefined;
    const state = sharedCache();
    const key = `${state.epoch}:${state.nav_epoch}:${currentBuild}`;
    if (
      manifest?.cacheEpoch === state.epoch &&
      manifest?.navEpoch === state.nav_epoch &&
      safe(manifest)
    ) {
      observed = "";
      dirtySince = 0;
      return;
    }
    const now = Date.now();
    if (observed !== key) {
      observed = key;
      changedAt = now;
      dirtySince ||= now;
    }
    if (
      now - changedAt < (config.showcase?.publishDebounceMs ?? 1000) &&
      now - dirtySince < 5000
    )
      return;
    await generate();
  }
  const publicationTimer = setInterval(() => {
    polling ??= pollPublication()
      .catch((error) => app.log.error(error))
      .finally(() => {
        polling = undefined;
      });
  }, 500);
  publicationTimer.unref();
  app.addHook("preClose", async () => {
    closed = true;
    clearInterval(publicationTimer);
    child?.kill("SIGTERM");
    await running;
    await polling;
  });
  const publicationStatus = () => ({
    state: !available
      ? "unavailable"
      : running || sharedCache().lease_until > Date.now()
        ? "publishing"
        : sharedCache().last_error
          ? "failed"
          : manifest
            ? !usesCurrentSiteLanguage() ||
              manifest.cacheEpoch !== sharedCache().epoch ||
              manifest.navEpoch !== sharedCache().nav_epoch
              ? "pending"
              : "published"
            : "pending",
    version: manifest?.version,
    invalidationEpoch: sharedCache().epoch,
    publishedEpoch: manifest?.cacheEpoch,
    metrics: manifest?.metrics,
    error: sharedCache().last_error
      ? "Publishing failed. Check the server logs and retry."
      : undefined,
  });
  if (context.publication) {
    context.publication.status = async () => {
      await loadManifest();
      return publicationStatus();
    };
    context.publication.publish = async () => {
      invalidate();
      await generate();
    };
  }
  app.get("/showcase-status", async (_request, reply) => {
    await loadManifest();
    return reply.header("Cache-Control", "no-store").send(publicationStatus());
  });
  app.post<{ Body: { scope?: string } }>(
    "/templates/api/revalidate",
    async (request, reply) => {
      const secret = process.env.REVALIDATE_SECRET;
      const expected = Buffer.from(`Bearer ${secret ?? ""}`);
      const supplied = Buffer.from(request.headers.authorization ?? "");
      if (
        !secret ||
        supplied.length !== expected.length ||
        !timingSafeEqual(supplied, expected)
      )
        return reply.code(401).send({ error: "unauthorized" });
      if (
        request.body !== undefined &&
        (request.body === null ||
          typeof request.body !== "object" ||
          Array.isArray(request.body))
      )
        return reply.code(400).send({ error: "invalid_scope" });
      const scope = request.body?.scope ?? "templates";
      if (!["templates", "nav", "all"].includes(scope))
        return reply.code(400).send({ error: "invalid_scope" });
      invalidate(scope);
      return reply.header("Cache-Control", "no-store").send({
        revalidated:
          scope === "all"
            ? ["templates:all", "sitemap", "nav:features"]
            : scope === "nav"
              ? ["nav:features"]
              : ["templates:all", "sitemap"],
      });
    },
  );
  app.get("/robots.txt", async (_request, reply) =>
    reply
      .type("text/plain")
      .send(
        `User-agent: *\nDisallow: /admin\nDisallow: /login\nSitemap: ${base}/sitemap.xml\n`,
      ),
  );
  let sitemap: { value: string; at: number; epoch: number } | undefined;
  let sitemapLoading: Promise<string> | undefined;
  app.get("/sitemap.xml", async (_request, reply) => {
    const epoch = sharedCache().epoch;
    try {
      if (
        !sitemap ||
        sitemap.epoch !== epoch ||
        Date.now() - sitemap.at >= (config.showcase?.sitemapTtlMs ?? 21_600_000)
      ) {
        sitemapLoading ??= (async () => {
          await ensureAvailable();
          if (!manifest || !safe(manifest)) throw new Error("publish_pending");
          const value = await readFile(
            path.join(root, manifest.version, "sitemap.xml"),
            "utf8",
          );
          // Keep it stale until the background publish for this invalidation has completed.
          sitemap = { value, at: Date.now(), epoch: manifest.cacheEpoch ?? -1 };
          return value;
        })().finally(() => {
          sitemapLoading = undefined;
        });
        await sitemapLoading;
      }
      return reply
        .header(
          "Cache-Control",
          "public, s-maxage=3600, stale-while-revalidate=86400",
        )
        .type("application/xml")
        .send(sitemap!.value);
    } catch (error) {
      app.log.error(error);
      if (sitemap)
        return reply
          .header(
            "Cache-Control",
            "public, s-maxage=3600, stale-while-revalidate=86400",
          )
          .type("application/xml")
          .send(sitemap.value);
      return reply
        .code(503)
        .header("Cache-Control", "no-store")
        .send({ error: "publish_pending" });
    }
  });
  // Data is selected by a canonical URL, never by user-provided filesystem paths.
  app.get<{ Querystring: { path?: string; version?: string } }>(
    "/showcase-data",
    async (request, reply) => {
      const { path: requestedPath, version } = request.query;
      const requireCurrentSiteLanguage =
        !version && !explicitLocaleFromPath(requestedPath ?? "");
      await ensureAvailable(requireCurrentSiteLanguage);
      if (
        !manifest ||
        !safe(manifest) ||
        !requestedPath ||
        (requireCurrentSiteLanguage && !usesCurrentSiteLanguage())
      )
        return reply.code(503).send({ error: "publish_pending" });
      if (
        requestedPath.includes("/template/") ||
        requestedPath.includes("/detail/")
      ) {
        const id = Number(requestedPath.split("/").at(-1));
        if (!Number.isSafeInteger(id) || !getListedTemplateById(db, id))
          return reply
            .code(404)
            .header("Cache-Control", "no-store")
            .send({ error: "not_found" });
      }
      let requestedManifest = manifest;
      if (version && version !== manifest.version) {
        if (!/^\d+-\d+$/.test(version))
          return reply.code(409).send({ error: "version_expired" });
        try {
          requestedManifest = JSON.parse(
            await readFile(path.join(root, version, "manifest.json"), "utf8"),
          );
        } catch {
          return reply.code(409).send({ error: "version_expired" });
        }
        if (!safe(requestedManifest))
          return reply.code(409).send({ error: "version_expired" });
      }
      let page = requestedManifest.pages[requestedPath];
      if (
        !page &&
        !version &&
        (running || manifest.cacheEpoch !== sharedCache().epoch)
      ) {
        await generate();
        await loadManifest();
        // A publication started before the latest edit may finish first.
        // Publish that newer revision before deciding whether this route exists.
        if (
          manifest &&
          manifest.cacheEpoch !== sharedCache().epoch &&
          !sharedCache().last_error
        ) {
          await generate();
          await loadManifest();
        }
        requestedManifest = manifest ?? requestedManifest;
        page = requestedManifest.pages[requestedPath];
      }
      if (!page && requestedManifest.cacheEpoch !== sharedCache().epoch) {
        if (version)
          return reply
            .code(409)
            .header("Cache-Control", "no-store")
            .send({ error: "version_expired" });
        return reply
          .code(503)
          .header("Cache-Control", "no-store")
          .header("Retry-After", "1")
          .send({ error: "publish_pending" });
      }
      if (!page) return reply.code(404).send({ error: "not_found" });
      const gzip =
        requestedManifest.encoding === "gzip" &&
        /\bgzip\b/.test(request.headers["accept-encoding"] || "");
      if (gzip) reply.header("Content-Encoding", "gzip");
      return reply
        .header("Vary", "Accept-Encoding")
        .header("Cache-Control", "no-store")
        .type("application/json")
        .send(await artifact(requestedManifest, page.file, "json", gzip));
    },
  );
  const routes = [
    "/",
    "/search",
    "/about",
    "/how-to-use",
    "/collections",
    "/collections/*",
    "/category/*",
    "/collection/*",
    "/tag/*",
    "/detail/*",
    "/page/*",
    "/templates",
    "/templates/*",
    "/template/*",
    "/hot-key/*",
  ];
  for (const prefix of ["", ...showcaseLocales.map(localePrefix)]) {
    if (prefix)
      app.get(prefix, (request, reply) => {
        const url = new URL(request.url, "http://store.local");
        return reply.redirect(prefix + "/" + url.search, 301);
      });
    for (const route of routes)
      app.get(prefix + route, async (request, reply) => {
        const url = new URL(request.url, "http://store.local");
        const original = url.pathname.slice(prefix.length);
        const pathname =
          legacyShowcasePath(original).replace(/\/+$/, "") || "/";
        if (!isShowcasePath(pathname)) return reply.code(404).send();
        url.pathname = pathname;
        const redirect = (target: string) =>
          reply.redirect(prefix + target + url.search, 301);

        async function missingTemplate() {
          return reply
            .code(404)
            .header("Cache-Control", "no-store")
            .type("text/html")
            .send(
              (await storefrontShell()).replace(
                "</head>",
                '<meta name="robots" content="noindex,follow"></head>',
              ),
            );
        }

        if (pathname.startsWith("/template/")) {
          const id = Number(pathname.split("/").at(-1));
          const row = Number.isSafeInteger(id)
            ? getListedTemplateById(db, id)
            : undefined;
          if (!row) return missingTemplate();
          const canonical = detailPath(
            row.id,
            stableSlug(db, "template", row.id, row.title),
          );
          if (!matchesTemplateDetailPath(pathname, canonical)) {
            // Keep the old ID-only entry points, but do not redirect changed slugs.
            if (
              /^\/(?:template|detail)\/\d+\/?$/.test(original) ||
              /^\/templates\/(?:template\/)?\d+\/?$/.test(original)
            )
              return redirect(canonical);
            return missingTemplate();
          }
          url.pathname = canonical;
        }
        if (url.searchParams.has("category_id")) {
          const category = listPublicCategories(db).find(
            (row) => String(row.id) === url.searchParams.get("category_id"),
          );
          if (category) {
            url.searchParams.delete("category_id");
            return redirect(
              "/category/" +
                encodeURIComponent(
                  stableSlug(db, "category", category.id, category.name),
                ),
            );
          }
        }
        const topic = url.pathname.match(
          /^\/collection\/([^/]+)(\/page\/[^/]+)?$/,
        );
        if (topic) {
          const segment = decodeURIComponent(topic[1]);
          const registered = db
            .prepare(
              "SELECT 1 FROM showcase_slug WHERE kind='collection' AND slug=?",
            )
            .get(segment);
          const row =
            !registered &&
            listCollectionsForAdmin(db)
              .filter((row) => row.visible === 1)
              .find(
                (row) => String(row.id) === segment || row.name === segment,
              );
          if (row) {
            const canonical =
              "/collection/" +
              encodeURIComponent(
                stableSlug(db, "collection", row.id, row.name),
              ) +
              (topic[2] || "");
            if (canonical !== url.pathname) return redirect(canonical);
          }
        }
        if (pathname.startsWith("/tag/")) {
          const [, , segment] = pathname.split("/");
          const tag = decodeURIComponent(segment);
          if (tag.startsWith("#"))
            return redirect(
              "/tag/" +
                encodeTopicSegment(tag.replace(/^#+/, "")) +
                pathname.slice("/tag/".length + segment.length),
            );
        }
        if (/\/page\/1$/.test(pathname))
          return redirect(pathname.replace(/\/page\/1$/, "") || "/");
        if (url.searchParams.has("tag")) {
          const tag = url.searchParams.get("tag")!;
          url.searchParams.delete("tag");
          return redirect("/tag/" + encodeTopicSegment(tag.replace(/^#+/, "")));
        }
        if (url.searchParams.has("page")) {
          const page = url.searchParams.get("page")!;
          url.searchParams.delete("page");
          if (!/^[1-9]\d*$/.test(page)) return reply.code(404).send();
          return redirect(showcasePagePath(pathname, page));
        }
        if (pathname !== original) return redirect(pathname);

        // Search is dynamic and does not generate an indexable snapshot.
        if (url.searchParams.has("q") && pathname !== "/search" && available)
          await ensureAvailable();
        if (
          pathname === "/search" ||
          (url.searchParams.has("q") &&
            (!available || manifest?.pages[prefix + pathname]))
        ) {
          const shell = await storefrontShell();
          return reply
            .type("text/html")
            .header("Cache-Control", "no-store")
            .send(
              shell.replace(
                "</head>",
                '<meta name="robots" content="noindex,follow"></head>',
              ),
            );
        }
        if (!available)
          return reply
            .header("Cache-Control", "no-store")
            .type("text/html")
            .send(await storefrontShell());
        const requireCurrentSiteLanguage = prefix === "";
        await ensureAvailable(requireCurrentSiteLanguage);
        if (
          !manifest ||
          !safe(manifest) ||
          (requireCurrentSiteLanguage && !usesCurrentSiteLanguage())
        )
          return reply
            .code(503)
            .header("Cache-Control", "no-store")
            .header("Retry-After", "5")
            .type("text/html")
            .send(await unavailablePage(prefix + url.pathname));
        let page = manifest.pages[prefix + url.pathname];
        if (!page && (running || manifest.cacheEpoch !== sharedCache().epoch)) {
          await generate();
          await loadManifest();
          // A publication started before the latest edit may finish first.
          // Publish that newer revision before deciding whether this route exists.
          if (
            manifest &&
            manifest.cacheEpoch !== sharedCache().epoch &&
            !sharedCache().last_error
          ) {
            await generate();
            await loadManifest();
          }
          page = manifest?.pages[prefix + url.pathname];
        }
        if (!page && manifest?.cacheEpoch !== sharedCache().epoch)
          return reply
            .code(503)
            .header("Cache-Control", "no-store")
            .header("Retry-After", "1")
            .type("text/html")
            .send(await unavailablePage(prefix + url.pathname));
        if (!page && /^\/(category|collection|tag)\//.test(url.pathname)) {
          const { render, formatMessage } = await import(
            pathToFileURL(path.join(webDir, "../dist-ssr/entry-server.js"))
              .href +
              "?build=" +
              currentBuild
          );
          const home = manifest.pages[prefix + "/"] ?? manifest.pages["/"];
          const source = JSON.parse(
            (await artifact(manifest, home.file, "json")).toString(),
          );
          const data = {
            version: manifest.version,
            locale:
              explicitLocaleFromPath(prefix) ?? getSettings(db).siteLanguage,
            notFound: true,
            resources: { store: source.resources.store },
            meta: {
              path: prefix + url.pathname,
              title: "",
              description: "",
              image: "",
              canonical: base + prefix + url.pathname,
              indexable: false,
            },
          };
          data.meta.title = formatMessage(
            "showcase",
            "common.error.pageNotFound",
            undefined,
            data.locale,
          );
          data.meta.description = formatMessage(
            "showcase",
            "common.error.pageNotFoundDescription",
            undefined,
            data.locale,
          );
          const shell = await storefrontShell();
          return reply
            .code(404)
            .header("Cache-Control", "no-store")
            .type("text/html")
            .send(
              withStoreIcon(shell, source.resources.store.logo)
                .replace(/<html\b[^>]*>/i, `<html lang="${data.locale}">`)
                .replace(
                  /<title>.*?<\/title>/s,
                  `<title>${escapeHtml(data.meta.title)}</title><meta name="robots" content="noindex,follow">`,
                )
                .replace(
                  '<div id="root"></div>',
                  `<div id="root">${render(market + prefix + url.pathname, data)}</div><script id="showcase-data" type="application/json">${safeJson(data)}</script>`,
                ),
            );
        }
        if (!page)
          return reply
            .code(404)
            .type("text/html")
            .send("<h1>Page not found</h1>");
        const gzip =
          manifest.encoding === "gzip" &&
          /\bgzip\b/.test(request.headers["accept-encoding"] || "");
        if (gzip) reply.header("Content-Encoding", "gzip");
        return reply
          .header("Vary", "Accept-Encoding")
          .header("X-Showcase-Version", manifest.version)
          .header("Cache-Control", "no-store")
          .type("text/html")
          .send(
            await artifact(manifest, page.file, "html", gzip).catch(
              async (error) => {
                app.log.error(error);
                reply
                  .code(503)
                  .removeHeader("Content-Encoding")
                  .header("Retry-After", "5");
                return unavailablePage(prefix + url.pathname);
              },
            ),
          );
      });
  }
}
