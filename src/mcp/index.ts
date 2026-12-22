import fastifyRateLimit from '@fastify/rate-limit';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import type { FastifyPluginAsync } from 'fastify';

import { bearerToken, useApiToken, type ApiTokenRow } from '../api-tokens.js';
import type { AdminService } from '../admin-service/index.js';
import type { StoreContext } from '../context.js';
import { createMcpServer } from './tools.js';

export interface McpContext extends StoreContext {
  service: AdminService;
  version: string;
}

// The MCP server for the store's admin, at /mcp: Streamable HTTP without
// sessions, so each POST gets a fresh server and transport. Only an API
// token gets in (never the admin page's cookie), and requests share the
// admin API's per-address rate limit settings.
const mcpRoutes: FastifyPluginAsync<McpContext> = async (app, { db, config, service, version }) => {
  await app.register(fastifyRateLimit, { global: false });
  app.addHook(
    'onRequest',
    app.rateLimit({
      max: config.apiRateLimit,
      timeWindow: '1 minute',
      errorResponseBuilder: (_request, context) => ({
        statusCode: 429,
        error: 'rate_limited',
        message: `At most ${context.max} API requests a minute; retry in ${context.after}`,
      }),
    }),
  );

  const tokens = new WeakMap<object, ApiTokenRow>();
  app.addHook('onRequest', async (request, reply) => {
    const token = bearerToken(request.headers.authorization);
    if (token === undefined) {
      return reply
        .code(401)
        .header('www-authenticate', 'Bearer')
        .send({ error: 'unauthorized', message: 'Send an API token from Settings > API Access as Authorization: Bearer <token>' });
    }
    const row = useApiToken(db, token);
    if (!row) {
      request.log.warn({ route: '/mcp' }, 'invalid API token refused');
      return reply.code(401).header('www-authenticate', 'Bearer').send({ error: 'invalid_token', message: 'The API token is not valid' });
    }
    tokens.set(request, row);
  });

  app.post('/', async (request, reply) => {
    const server = createMcpServer(service, tokens.get(request)!, request.log, version);
    const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true });
    reply.hijack();
    reply.raw.on('close', () => {
      void transport.close();
      void server.close();
    });
    await server.connect(transport);
    await transport.handleRequest(request.raw, reply.raw, request.body);
  });

  // Stateless: no event stream to open and no session to end.
  const notAllowed = async (_request: unknown, reply: import('fastify').FastifyReply) =>
    reply.code(405).header('allow', 'POST').send({ error: 'method_not_allowed', message: 'Use POST' });
  app.get('/', notAllowed);
  app.delete('/', notAllowed);
};

export default mcpRoutes;
