import { registerBulkRoutes } from './admin-bulk.js';
import { getPresentation, parsePresentationUpdate } from './showcase-presentation.js';
import { getMediaOptimization, mediaOptimizationSettings, setMediaOptimization } from './media-optimization-settings.js';
import { tagRoutes } from './tags.js';
import fastifyRateLimit from '@fastify/rate-limit';
import type { FastifyPluginAsync, FastifyRequest } from 'fastify';
import { fromNodeHeaders } from 'better-auth/node';

import { bearerToken, useApiToken, type ApiTokenRow } from './api-tokens.js';
import { clearMustChangePassword, trustedOrigins, type StoreAuth } from './auth.js';
import { upgradeExecutionId, upgradeRequest, type AwsUpgrade } from './aws-upgrade.js';
import type { AdminService } from './admin-service/index.js';
import { sendResult } from './admin-service/http.js';
import type { StoreContext } from './context.js';
import type { SoftwareUpdate } from './release-updates.js';
import adminBannerRoutes from './admin-banner-routes.js';
import adminCategoryRoutes from './admin-category-routes.js';
import adminCollectionRoutes from './admin-collection-routes.js';
import { localUpdateRoutes } from './local-updates.js';
import adminUploadRoutes from './admin-upload-routes.js';

export interface AdminContext extends StoreContext {
  auth: StoreAuth;
  // Shared with the MCP server, so both run the same rules.
  service: AdminService;
  checkSoftwareUpdate: () => Promise<SoftwareUpdate>;
  awsUpgrade: AwsUpgrade | null;
  localUpdateDirectory?: string;
}

interface AdminUser {
  id: string;
  email: string;
  mustChangePassword: boolean;
}

const MIN_PASSWORD_LENGTH = 8;

// Routes an admin may use before replacing the initial password.
const BEFORE_PASSWORD_CHANGE = new Set(['/api/admin/me', '/api/admin/password']);

declare module 'fastify' {
  interface FastifyRequest {
    adminUser?: AdminUser;
    // The API token a request authenticated with, instead of a session.
    apiToken?: ApiTokenRow;
  }
  interface FastifyContextConfig {
    // Account and credential routes: a signed-in admin only, never a token.
    sessionOnly?: boolean;
  }
}

const SESSION_ONLY = { config: { sessionOnly: true } };

function adminUser(request: FastifyRequest): AdminUser {
  if (!request.adminUser) throw new Error('admin route reached without a session');
  return request.adminUser;
}

// The admin API behind the session Better Auth issues at /api/auth.
// Errors are { error, message } with a stable error code.
const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

// The browser origin of a request, from Origin or else Referer.
function requestOrigin(request: FastifyRequest): string | undefined {
  const origin = request.headers.origin ?? request.headers.referer;
  if (!origin) return undefined;
  try {
    return new URL(origin).origin;
  } catch {
    return undefined;
  }
}

const adminRoutes: FastifyPluginAsync<AdminContext> = async (app, { db, auth, config, storage, service, publication, checkSoftwareUpdate, awsUpgrade, localUpdateDirectory }) => {
  const allowedOrigins = new Set(trustedOrigins(config));
  const adminPrefixLength = config.adminGateway?.prefix.length ?? 0;

  // Token requests, valid or not, are limited per client address; a
  // signed-in admin in the browser is not.
  await app.register(fastifyRateLimit, { global: false });
  app.addHook(
    'onRequest',
    app.rateLimit({
      max: config.apiRateLimit,
      timeWindow: '1 minute',
      allowList: (request) => bearerToken(request.headers.authorization) === undefined,
      errorResponseBuilder: (_request, context) => ({
        statusCode: 429,
        error: 'rate_limited',
        message: `At most ${context.max} API requests a minute; retry in ${context.after}`,
      }),
    }),
  );

  app.addHook('onRequest', async (request, reply) => {
    // A script or AI assistant with an API token. Browsers never add an
    // Authorization header on their own, so the Origin check that guards
    // the session cookie is not needed here.
    const token = bearerToken(request.headers.authorization);
    if (token !== undefined) {
      const row = useApiToken(db, token);
      if (!row) {
        request.log.warn({ method: request.method, route: request.routeOptions.url }, 'invalid API token refused');
        return reply.code(401).send({ error: 'invalid_token', message: 'The API token is not valid' });
      }
      if (request.routeOptions.config.sessionOnly) {
        request.log.warn(
          { api_token: { id: row.id, name: row.name, prefix: row.token_prefix }, method: request.method, route: request.routeOptions.url },
          'API token refused on a session-only route',
        );
        return reply.code(403).send({ error: 'session_required', message: 'Sign in to the admin page for this' });
      }
      request.apiToken = row;
      return;
    }

    const { headers, response: session } = await auth.api.getSession({
      headers: fromNodeHeaders(request.headers),
      returnHeaders: true,
    });
    // getSession extends an active session; pass the refreshed cookie on.
    const cookies = headers.getSetCookie();
    if (cookies.length > 0) reply.header('set-cookie', cookies);
    if (!session) return reply.code(401).send({ error: 'unauthorized', message: 'Sign in first' });
    // The session cookie rides along on any same-site request, so changes
    // must come from the store's own pages (Better Auth checks its own
    // routes the same way).
    if (!SAFE_METHODS.has(request.method)) {
      const origin = requestOrigin(request);
      if (!origin || !allowedOrigins.has(origin)) {
        return reply.code(403).send({ error: 'invalid_origin', message: 'Open the admin page at the store address' });
      }
    }
    const user = session.user as typeof session.user & { mustChangePassword?: boolean | null };
    request.adminUser = {
      id: user.id,
      email: user.email,
      mustChangePassword: user.mustChangePassword === true,
    };
    const path = request.url.split('?')[0].slice(adminPrefixLength);
    if (request.adminUser.mustChangePassword && !BEFORE_PASSWORD_CHANGE.has(path)) {
      return reply.code(403).send({ error: 'password_change_required', message: 'Change the initial password first' });
    }
  });

  // Every change made with a token is logged with the token that made it,
  // so the admin can trace what a script or assistant did.
  app.addHook('onResponse', async (request, reply) => {
    if (!request.apiToken || SAFE_METHODS.has(request.method)) return;
    request.log.info(
      {
        api_token: { id: request.apiToken.id, name: request.apiToken.name, prefix: request.apiToken.token_prefix },
        method: request.method,
        route: request.routeOptions.url,
        params: request.params,
        status: reply.statusCode,
      },
      'admin change made with an API token',
    );
  });

  app.get('/me', SESSION_ONLY, async (request) => {
    const user = adminUser(request);
    return {
      email: user.email,
      must_change_password: user.mustChangePassword,
    };
  });

  await app.register(localUpdateRoutes, { directory: localUpdateDirectory });

  app.get('/software-update', SESSION_ONLY, async () => checkSoftwareUpdate());

  app.post('/software-upgrade', SESSION_ONLY, async (request, reply) => {
    const input = upgradeRequest.safeParse(request.body);
    if (!input.success) return reply.code(400).send({ error: 'invalid_request', message: 'Invalid upgrade request.' });
    const update = await checkSoftwareUpdate();
    if (!awsUpgrade || !update.in_app_upgrade || update.release?.version !== input.data.target_version) {
      return reply.code(409).send({ error: 'upgrade_unavailable', message: 'Check for updates again before starting the upgrade.' });
    }
    try {
      const execution = await awsUpgrade.start(input.data.target_version, input.data.request_id);
      request.log.info({ execution: execution.execution_id, version: execution.target_version }, 'admin started AWS upgrade');
      return reply.code(202).send(execution);
    } catch (error) {
      request.log.error({ err: error }, 'could not start AWS upgrade');
      return reply.code(502).send({ error: 'upgrade_service_unavailable', message: 'Could not start the upgrade. Try again.' });
    }
  });

  app.get('/software-upgrade/:id', SESSION_ONLY, async (request, reply) => {
    const input = upgradeExecutionId.safeParse(request.params);
    if (!input.success) return reply.code(400).send({ error: 'invalid_request', message: 'Invalid upgrade execution ID.' });
    try {
      const execution = await awsUpgrade?.status(input.data.id);
      if (!execution) return reply.code(404).send({ error: 'upgrade_not_found', message: 'Upgrade execution not found.' });
      return execution;
    } catch (error) {
      request.log.error({ err: error }, 'could not read AWS upgrade status');
      return reply.code(502).send({ error: 'upgrade_service_unavailable', message: 'Could not check the upgrade status. Try again.' });
    }
  });

  app.post<{ Body: { current_password?: unknown; new_password?: unknown } }>('/password', SESSION_ONLY, async (request, reply) => {
    const user = adminUser(request);
    const { current_password: currentPassword, new_password: newPassword } = request.body ?? {};
    if (typeof currentPassword !== 'string' || typeof newPassword !== 'string') {
      return reply.code(400).send({ error: 'invalid_request', message: 'current_password and new_password are required' });
    }
    if (newPassword.length < MIN_PASSWORD_LENGTH) {
      return reply.code(400).send({ error: 'weak_password', message: `Use at least ${MIN_PASSWORD_LENGTH} characters` });
    }
    if (newPassword === currentPassword) {
      return reply.code(400).send({ error: 'same_password', message: 'Choose a password different from the current one' });
    }
    try {
      // Signs out every other session and issues a fresh cookie for this one.
      const { headers } = await auth.api.changePassword({
        body: {
          currentPassword,
          newPassword,
          revokeOtherSessions: true,
        },
        headers: fromNodeHeaders(request.headers),
        returnHeaders: true,
      });
      const cookies = headers.getSetCookie();
      if (cookies.length > 0) reply.header('set-cookie', cookies);
    } catch {
      return reply.code(400).send({ error: 'wrong_password', message: 'The current password is not correct' });
    }
    clearMustChangePassword(db, user.id);
    return { ok: true };
  });

  app.get('/showcase', async () => publication?.status?.() ?? { state: 'unavailable' });
  app.post('/showcase/publish', async (_request, reply) => {
    if (!publication?.publish) return reply.code(409).send({ error: 'showcase_unavailable', message: 'Build the public site before publishing.' });
    void publication.publish().catch(error => app.log.error(error));
    return reply.code(202).send({ accepted: true });
  });
  app.get('/presentation', async () => getPresentation(db));
  app.put('/presentation', async (request, reply) => {
    const parsed = parsePresentationUpdate(request.body, getPresentation(db));
    if (!parsed.success) return reply.code(400).send({ error: 'invalid_presentation', message: 'Check the presentation fields and use HTTP(S) links.' });
    db.prepare('UPDATE showcase_presentation SET content=? WHERE id=1').run(JSON.stringify(parsed.data));
    return parsed.data;
  });
  app.get('/settings', async () => service.settings.get());

  app.put('/settings', async (request, reply) => sendResult(reply, service.settings.update(request.body)));
  app.get('/media-optimization', async () => getMediaOptimization(db));
  app.put('/media-optimization', async (request, reply) => {
    const parsed = mediaOptimizationSettings.safeParse(request.body);
    if (!parsed.success) return reply.code(400).send({ error: 'invalid_media_optimization', message: 'Invalid media optimization settings' });
    return setMediaOptimization(db, parsed.data);
  });

  app.post('/store-key', SESSION_ONLY, async () => service.settings.rotateStoreKey());

  app.get('/api-tokens', SESSION_ONLY, async () => service.apiTokens.list());

  app.post('/api-tokens', SESSION_ONLY, async (request, reply) => sendResult(reply, service.apiTokens.create(request.body), 201));

  app.delete<{ Params: { id: string } }>('/api-tokens/:id', SESSION_ONLY, async (request, reply) =>
    sendResult(reply, service.apiTokens.revoke(request.params.id), 204),
  );

  await app.register(adminBannerRoutes, { db, storage, config });
  await app.register(adminCategoryRoutes, { db, service });
  await app.register(adminCollectionRoutes, { db, service });
  await app.register(adminUploadRoutes, { service });

  await app.register(tagRoutes(db, true));

  app.get('/templates', async (request, reply) => sendResult(reply, service.templates.list(request.query as object)));

  // Changes status, category and tags of up to 50 templates at once.
  registerBulkRoutes(app, db, 'template');
  app.patch('/templates', async (request, reply) => sendResult(reply, service.templates.updateMany(request.body)));

  // Detail preview for the admin, including unlisted templates.
  app.get<{ Params: { id: string } }>('/templates/:id', async (request, reply) =>
    sendResult(reply, service.templates.get(request.params.id)),
  );

  // Edits title, description, tags and category, and lists or unlists the
  // template.
  app.patch<{ Params: { id: string } }>('/templates/:id', async (request, reply) =>
    sendResult(reply, service.templates.update(request.params.id, request.body)),
  );

  app.delete<{ Params: { id: string } }>('/templates/:id', async (request, reply) =>
    sendResult(reply, service.templates.delete(request.params.id), 204),
  );
};

export default adminRoutes;
