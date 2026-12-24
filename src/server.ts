import { registerShowcaseStatic } from './showcase-static.js';
import fastifyMultipart from '@fastify/multipart';
import fastifyStatic from '@fastify/static';
import fastifySwagger from '@fastify/swagger';
import fastifySwaggerUi from '@fastify/swagger-ui';
import Fastify, { type FastifyServerOptions, type onRequestHookHandler } from 'fastify';
import { timingSafeEqual } from 'node:crypto';
import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

import adminRoutes from './admin-routes.js';
import { AUTH_BASE_PATH, createAuth } from './auth.js';
import authRoutes from './auth-routes.js';
import { createAdminService } from './admin-service/index.js';
import { loadConfig } from './config.js';
import mcpRoutes from './mcp/index.js';
import { openDatabase } from './db.js';
import { checkResponsesAgainstDocs } from './openapi/check.js';
import { buildOpenApiDocument } from './openapi/document.js';
import { getSettings, seedSettings } from './settings.js';
import { servableFileExists } from './media.js';
import { isFileName } from './file-urls.js';
import { S3Storage } from './s3-storage.js';
import { LocalStorage, immutableFileCacheControl, type FileStorage } from './storage.js';
import publicRoutes from './public-routes.js';
import uploadRoutes from './upload-routes.js';
import { sweepOrphanedFiles } from './file-gc.js';
import { startMediaOptimizationConfiguration } from './media-optimization-settings.js';
import { startMediaOptimizer } from './media-optimizer.js';
import { withAssetBase, withStoreIcon, withStoreTitle } from './showcase-build.js';
import { getPresentation } from './showcase-presentation.js';
import { rewriteMarketRequest } from './showcase-market.js';
import { isShowcasePath } from './showcase-routes.js';
import { createUpdateChecker, getDeploymentType } from './release-updates.js';
import { createAwsUpgrade, type AwsUpgrade } from './aws-upgrade.js';
import { SWEEP_INTERVAL_MS, sweepExpiredUploads } from './upload-sweep.js';
import { buildInfo } from './version.js';
import vnflow from './vnflow/index.js';

const ADMIN_PAGES = [
  '/login',
  '/admin',
  '/admin/*',
];

declare module 'fastify' {
  interface FastifyInstance {
    // Every route, as registered; tests check the OpenAPI document by it.
    registeredRoutes: Array<{ method: string; url: string }>;
  }
}

export interface BuildServerOptions {
  env?: Record<string, string | undefined>;
  logger?: FastifyServerOptions['logger'];
  webDistDirectory?: string;
  mediaOptimizationWorker?: boolean;
  awsUpgrade?: AwsUpgrade;
  // Tests only: called for each response that differs from the OpenAPI
  // document.
  onUndocumentedResponse?: (violation: string) => void;
}

// The Store key (access_token) and upload tokens (token) must not reach logs.
export function redactAccessToken(url: string): string {
  return url.replace(/([?&](?:access_token|token)=)[^&]*/g, '$1REDACTED');
}

const sourceDirectory = path.dirname(fileURLToPath(import.meta.url));

export async function buildServer(options: BuildServerOptions = {}) {
  const env = options.env ?? process.env;
  const config = loadConfig(env);
  const build = buildInfo(env);
  const deployment = getDeploymentType(env);
  const localUpdateDirectory = deployment === 'docker' || deployment === 'docker_compose'
    ? env.LOCAL_UPDATE_DIR ?? env.QA_UPDATE_DIR
    : undefined;
  const market = config.showcasePublicUrl ? new URL(config.showcasePublicUrl).pathname.replace(/\/$/, '') : '';
  const adminGateway = config.adminGateway;
  const adminPrefix = adminGateway?.prefix ?? '';
  const app = Fastify({
    rewriteUrl: market || adminGateway
      ? (request) => {
          const url = request.url ?? '/';
          const prefix = adminGateway && url.startsWith(adminPrefix + '/assets/') ? adminPrefix : market;
          return rewriteMarketRequest(url, request.method ?? 'GET', prefix);
        }
      : undefined,
    logger: options.logger ?? {
      serializers: {
        // The app may pass the Store key as ?access_token=; keep it out of logs.
        req: (request) => ({
          method: request.method,
          url: redactAccessToken(request.url),
        }),
      },
    },
    // Only JSON bodies are buffered; uploads stream with their own limits
    // (multipart plugin, Storage.stage), so this stays small.
    bodyLimit: 1024 * 1024,
    // Collection and Hot Key routes can contain percent-encoded Unicode titles.
    routerOptions: { maxParamLength: 2048 },
    trustProxy: config.trustProxy,
  });
  const registeredRoutes: Array<{ method: string; url: string }> = [];
  app.decorate('registeredRoutes', registeredRoutes);
  app.addHook('onRoute', (route) => {
    for (const method of [route.method].flat()) registeredRoutes.push({ method, url: route.url });
  });
  if (options.onUndocumentedResponse) checkResponsesAgainstDocs(app, options.onUndocumentedResponse, adminPrefix);
  if (config.showcasePublicUrl && market) {
    const storefront = config.showcasePublicUrl;
    app.addHook('onRequest', async (request, reply) => {
      if ((request.method === 'GET' || request.method === 'HEAD') &&
          request.originalUrl === request.url &&
          isShowcasePath(request.url.split('?')[0])) {
        return reply.header('Cache-Control', 'no-store').redirect(storefront + request.url, 302);
      }
    });
    app.addHook('onSend', async (request, reply, payload) => {
      const target = reply.getHeader('location');
      const pathname = request.originalUrl.split('?')[0];
      if (typeof target === 'string' && target.startsWith('/') && !target.startsWith('//') &&
          request.originalUrl !== request.url &&
          (pathname === market || pathname.startsWith(market + '/'))) {
        reply.header('Location', market + target);
      }
      return payload;
    });
  }
  app.log.info(build, 'VN Template Store');
  if (config.publicUrlDefaulted) {
    app.log.warn(
      `PUBLIC_URL is not set; using ${config.publicUrl}, which phones on the network cannot reach`,
    );
  }
  const db = openDatabase(config.dataDir);
  seedSettings(db, config.storeKey, config.storeName, config.siteLanguage);
  let storage: FileStorage;
  if (config.s3) {
    const s3 = new S3Storage(config.s3);
    await s3.selfCheck();
    storage = s3;
    app.log.info({ bucket: config.s3.bucket, direct_upload: s3.directUpload, file_base_url: config.fileBaseUrl }, 'Files are stored in S3');
  } else {
    storage = new LocalStorage(config.dataDir);
  }
  const stopMediaConfiguration = await startMediaOptimizationConfiguration(
    db, env.AWS_UPGRADE_URL, (err) => app.log.warn({ err }, 'AWS media optimization settings could not be read'),
  );
  const context = { db, storage, config, publication: {} };

  // Persistent, delayed file reclamation runs at start and hourly. Prevent
  // overlapping local sweeps and let in-flight storage I/O finish on shutdown.
  let sweeping: Promise<void> | undefined;
  const sweep = () => {
    if (sweeping) return sweeping;
    sweeping = (async () => {
      const report = (error: unknown, filePath: string) => app.log.error({ err: error, file: filePath }, 'file cleanup failed');
      try {
        await sweepExpiredUploads(db, storage, Date.now(), report);
        const result = await sweepOrphanedFiles(db, storage, config.dataDir, Date.now(), report);
        if (result.deleted || result.failed) app.log.info(result, 'orphaned file sweep');
      } catch (error) {
        app.log.error({ err: error }, 'file sweep failed');
      }
    })().finally(() => { sweeping = undefined; });
    return sweeping;
  };
  await sweep();
  const sweepTimer = setInterval(() => { void sweep(); }, SWEEP_INTERVAL_MS);
  sweepTimer.unref();
  // onClose hooks run in the order added: finish the sweep before closing DB.
  app.addHook('onClose', async () => {
    clearInterval(sweepTimer);
    await sweeping;
  });
  const closeOptimizer = (options.mediaOptimizationWorker ?? process.env.NODE_ENV !== 'test') ? startMediaOptimizer(
    db, storage, config.maxUploadBytes, (err) => app.log.warn({ err }, 'template media optimization failed'),
  ) : undefined;
  app.addHook('onClose', async () => {
    await stopMediaConfiguration();
    await closeOptimizer?.();
    db.close();
  });

  await app.register(fastifyMultipart, {
    limits: {
      fileSize: config.maxUploadBytes,
      files: 1,
    },
  });

  // Clients that label every request JSON may send an empty body (a report
  // with nothing to say); go-swagger accepts that, Fastify's default parser
  // does not.
  app.removeContentTypeParser('application/json');
  app.addContentTypeParser(
    'application/json',
    { parseAs: 'string' },
    (_request, body, done) => {
      const text = (body as string).trim();
      if (text === '') {
        done(null, undefined);
        return;
      }
      try {
        // Drops prototype-polluting keys, as Fastify's own parser does.
        done(
          null,
          JSON.parse(text, (key, value) =>
            key === '__proto__' || key === 'constructor' ? undefined : value,
          ),
        );
      } catch {
        const error = new Error('Body is not valid JSON') as Error & {
          statusCode: number;
        };
        error.statusCode = 400;
        done(error, undefined);
      }
    },
  );

  app.get('/healthz', async () => ({ ok: true, ...build, storage: storage.kind }));
  // The admin and public REST APIs, for scripts and API tools.
  const openApi = buildOpenApiDocument({ publicUrl: config.publicUrl, version: build.version, adminGateway });
  app.get('/openapi.json', async () => openApi);
  if (config.apiDocsUi) {
    await app.register(fastifySwagger, { mode: 'static', specification: { document: openApi as never } });
    await app.register(fastifySwaggerUi, { routePrefix: '/api-docs' });
  }
  await app.register(vnflow, { ...context, prefix: '/vnflow/api/v1' });
  await app.register(uploadRoutes, { ...context, prefix: '/upload' });
  await app.register(publicRoutes, { ...context, prefix: '/api/public' });
  const auth = await createAuth(db, config, (message) => app.log.warn(message));
  const service = createAdminService(context);
  const originToken = adminGateway ? Buffer.from(adminGateway.token) : undefined;
  const requireAdminGateway: onRequestHookHandler = async (request, reply) => {
    if (!originToken) return;
    const supplied = request.headers['x-vn-admin-origin'];
    const candidate = typeof supplied === 'string' ? Buffer.from(supplied) : Buffer.alloc(0);
    if (candidate.length !== originToken.length || !timingSafeEqual(candidate, originToken)) {
      return reply.code(403).header('Cache-Control', 'no-store').send({ error: 'invalid_origin', message: 'Use the Admin gateway.' });
    }
  };
  await app.register(async (admin) => {
    if (adminGateway) {
      admin.addHook('onRequest', requireAdminGateway);
      admin.addHook('onSend', async (_request, reply, payload) => {
        reply.header('Cache-Control', 'no-store');
        return payload;
      });
    }
    await admin.register(authRoutes, { auth, prefix: AUTH_BASE_PATH });
    await admin.register(adminRoutes, {
      ...context, auth, service, checkSoftwareUpdate: createUpdateChecker(build.version, env),
      awsUpgrade: options.awsUpgrade ?? createAwsUpgrade(env),
      localUpdateDirectory, prefix: '/api/admin',
    });
    await admin.register(mcpRoutes, { ...context, service, version: build.version, prefix: '/mcp' });
  }, { prefix: adminPrefix });
  // Uploaded files, only once the app has confirmed them (see FileStorage).
  if (storage instanceof LocalStorage) {
    await app.register(fastifyStatic, {
      root: storage.filesDir,
      prefix: '/files/',
      decorateReply: false,
      index: false,
      cacheControl: false,
      setHeaders(reply, filename) {
        // Upload IDs identify immutable files. App-generated *_cover files
        // can be overwritten and must continue to revalidate.
        const cacheControl = immutableFileCacheControl(path.basename(filename));
        reply.header('Cache-Control', cacheControl ?? 'public, max-age=0');
      },
    });
  } else {
    // Only names of finished uploads, so this never signs URLs for
    // arbitrary keys (or staged ones).
    app.route<{ Params: { name: string } }>({
      method: ['GET', 'HEAD'],
      url: '/files/:name',
      handler: async (request, reply) => {
        const { name } = request.params;
        if (!isFileName(name) || !servableFileExists(db, name)) return reply.code(404).send();
        return storage.serve(name, request, reply);
      },
    });
  }

  // web/dist exists in the Docker image and after a local `npm run build` in
  // web/; in dev the Vite server serves the pages and proxies the API here.
  const webDistDirectory =
    options.webDistDirectory ?? path.resolve(sourceDirectory, '..', 'web', 'dist');
  if (existsSync(path.join(webDistDirectory, 'index.html'))) {
    await app.register(fastifyStatic, {
      root: webDistDirectory,
      decorateReply: false,
      wildcard: true,
      index: false,
      setHeaders(reply, filename) {
        if (filename.includes(`${path.sep}assets${path.sep}`)) reply.header('Cache-Control', 'public, max-age=31536000, immutable');
      },
    });
    await registerShowcaseStatic(app, context, webDistDirectory);
    for (const route of ADMIN_PAGES) {
      app.get(adminPrefix + route, { onRequest: requireAdminGateway }, async (_request, reply) =>
        reply.header('Cache-Control', 'no-store').type('text/html').send(
          withStoreTitle(withStoreIcon(withAssetBase(await readFile(path.join(webDistDirectory, 'index.html'), 'utf8'), adminPrefix), getPresentation(db).logo), getSettings(db).storeName),
        ),
      );
    }
  }

  return app;
}

async function start() {
  const app = await buildServer();
  const { port } = loadConfig(process.env);
  await app.listen({ host: '0.0.0.0', port });
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  start().catch((error) => {
    console.error(error);
    process.exitCode = 1;
  });
}
