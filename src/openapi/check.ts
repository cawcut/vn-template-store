import type { FastifyInstance } from 'fastify';

import { ACCESS_ERRORS, API_ROUTES, type ApiRoute } from './routes.js';
import { errorBody } from './schemas.js';

// Checks every response of a documented route against the route's
// documentation: a documented status, and a body of the documented shape.
// Tests turn it on, so the whole suite keeps the OpenAPI document honest;
// the store never runs it in production.
export function checkResponsesAgainstDocs(app: FastifyInstance, report: (violation: string) => void, adminPrefix = '') {
  const routes = new Map<string, ApiRoute>(API_ROUTES.map((route) => [`${route.method} ${route.path}`, route]));

  app.addHook('onSend', async (request, reply, payload) => {
    const path = request.routeOptions.url?.startsWith(adminPrefix + '/api/admin')
      ? request.routeOptions.url.slice(adminPrefix.length)
      : request.routeOptions.url;
    const route = routes.get(`${request.method} ${path}`);
    if (!route) return payload;
    const where = `${request.method} ${request.routeOptions.url} -> ${reply.statusCode}`;
    const status = reply.statusCode;
    const body = () => {
      if (typeof payload !== 'string' || payload === '') return undefined;
      try {
        return JSON.parse(payload);
      } catch {
        report(`${where}: body is not JSON`);
        return undefined;
      }
    };

    if (status === route.success.status) {
      if (!route.success.schema) {
        if (payload !== undefined && payload !== '') report(`${where}: expected no body`);
        return payload;
      }
      const result = route.success.schema.safeParse(body());
      if (!result.success) report(`${where}: response does not match its schema: ${result.error.message}`);
      return payload;
    }
    // Failures the store itself does not answer (crashes) fail tests anyway.
    if (status >= 500) return payload;
    const codes = ({ ...ACCESS_ERRORS[route.access], ...route.errors } as Record<number, string[]>)[status];
    if (!codes) {
      report(`${where}: status not documented`);
      return payload;
    }
    const parsed = errorBody.safeParse(body());
    if (!parsed.success) report(`${where}: error body is not { error, message }`);
    else if (!codes.includes(parsed.data.error)) report(`${where}: error code ${parsed.data.error} not documented`);
    return payload;
  });
}
