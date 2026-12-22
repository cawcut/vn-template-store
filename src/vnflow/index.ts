import type { FastifyPluginAsync } from 'fastify';

import type { StoreContext } from '../context.js';
import { getSettings, isValidStoreKey } from '../settings.js';
import { extractToken } from './auth.js';
import mediaRoutes from './media.js';
import { publicTemplateRoutes, userTemplateRoutes } from './template.js';
import { AUTH_FAILED, success } from './response.js';

// The VN app's V1 API, mounted at /vnflow/api/v1 like VN's, so the app
// only changes its host. /user/* needs the Store key; /public/* is open.
const vnflow: FastifyPluginAsync<StoreContext> = async (app, options) => {
  // Fastify's options carry the plugin's own `prefix`; pass on only ours.
  const context: StoreContext = {
    db: options.db,
    storage: options.storage,
    config: options.config,
  };
  const { db } = context;

  await app.register(
    async (user) => {
      user.addHook('onRequest', async (request, reply) => {
        const query = request.query as { access_token?: string };
        const key = extractToken(request.headers.authorization, query.access_token);
        if (!isValidStoreKey(db, key)) return reply.code(401).send(AUTH_FAILED);
      });

      // Lets the app check the host and Store key before publishing.
      user.get('/store/verify', async () => success({ store_name: getSettings(db).storeName }));
      await user.register(mediaRoutes, context);
      await user.register(userTemplateRoutes, context);
    },
    { prefix: '/user' },
  );

  await app.register(publicTemplateRoutes, { ...context, prefix: '/public' });
};

export default vnflow;
