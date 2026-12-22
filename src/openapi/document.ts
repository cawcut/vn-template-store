import { z } from 'zod';

import { ACCESS_ERRORS, API_ROUTES, type ApiRoute } from './routes.js';
import { apiSchemas } from './schemas.js';

type JsonSchema = Record<string, unknown>;

const COMPONENT = (id: string) => `#/components/schemas/${id}`;

function clean(schema: JsonSchema): JsonSchema {
  const { $schema: _schema, $id: _id, ...rest } = schema;
  return rest;
}

// A $ref for a named schema, else the schema written out.
function schemaOf(schema: z.ZodType): JsonSchema {
  const meta = apiSchemas.get(schema);
  if (meta) return { $ref: COMPONENT(meta.id) };
  return clean(z.toJSONSchema(schema) as JsonSchema);
}

const toOpenApiPath = (path: string) => path.replace(/:(\w+)/g, '{$1}');

function operationId(route: ApiRoute): string {
  const words = route.path
    .split('/')
    .filter((part) => part && part !== 'api')
    .map((part) => (part.startsWith(':') ? `by-${part.slice(1)}` : part))
    .join('-')
    .split(/[-_]/);
  return route.method.toLowerCase() + words.map((word) => word[0].toUpperCase() + word.slice(1)).join('');
}

function parameters(route: ApiRoute) {
  const list: JsonSchema[] = [];
  for (const [where, object] of [
    ['path', route.params],
    ['query', route.query],
  ] as const) {
    if (!object) continue;
    for (const [name, field] of Object.entries(object.shape)) {
      const schema = field as z.ZodType;
      const { description, ...json } = clean(z.toJSONSchema(schema) as JsonSchema);
      list.push({
        name,
        in: where,
        required: where === 'path' || !schema.safeParse(undefined).success,
        ...(description ? { description } : {}),
        schema: json,
      });
    }
  }
  return list;
}

function requestBody(route: ApiRoute) {
  if (!route.body) return undefined;
  if (route.body === 'binary') {
    return { required: true, content: { 'application/octet-stream': { schema: { type: 'string', format: 'binary' } } } };
  }
  return { required: true, content: { 'application/json': { schema: schemaOf(route.body) } } };
}

const STATUS_TEXT: Record<number, string> = {
  400: 'Invalid request',
  401: 'Not signed in, or the API token is not valid',
  403: 'Not allowed',
  404: 'Not found',
  413: 'Too large',
  502: 'Upstream service unavailable',
  429: 'Too many API requests; see Retry-After',
};

function responses(route: ApiRoute) {
  const result: Record<string, JsonSchema> = {};
  const { status, schema } = route.success;
  result[status] = schema
    ? { description: 'Success', content: { 'application/json': { schema: schemaOf(schema) } } }
    : { description: 'Success, no content' };
  const errors = { ...ACCESS_ERRORS[route.access], ...route.errors } as Record<number, string[]>;
  for (const [code, codes] of Object.entries(errors).sort(([a], [b]) => Number(a) - Number(b))) {
    result[code] = {
      description: `${STATUS_TEXT[Number(code)]}. error is one of: ${codes.join(', ')}`,
      content: {
        'application/json': {
          schema: { allOf: [{ $ref: COMPONENT('Error') }, { properties: { error: { enum: codes } } }] },
        },
      },
    };
  }
  return result;
}

const SECURITY = {
  public: [],
  admin: [{ bearerAuth: [] }, { sessionCookie: [] }],
  session: [{ sessionCookie: [] }],
};

const DESCRIPTION = `The admin and public REST APIs of a self-hosted VN Template Store.

Admin routes accept an API token, created on the admin page under Settings > API Access, as \`Authorization: Bearer <token>\`. Account and credential routes (marked as needing the session cookie) take only a signed-in admin page.

Errors are JSON objects \`{ "error": "<code>", "message": "<text>" }\`; the error code is stable, the message is for people. Token requests are rate limited per address (429 with Retry-After).

Deleting a template, category or collection cannot be undone.`;

// The OpenAPI 3.1 document of the admin and public REST APIs.
export function buildOpenApiDocument(options: { publicUrl: string; version: string; adminGateway?: { url: string; prefix: string } }) {
  const { schemas } = z.toJSONSchema(apiSchemas, { uri: COMPONENT }) as { schemas: Record<string, JsonSchema> };
  const paths: Record<string, Record<string, JsonSchema>> = {};
  for (const route of API_ROUTES) {
    const path = toOpenApiPath(route.path);
    const params = parameters(route);
    const body = requestBody(route);
    (paths[path] ??= {})[route.method.toLowerCase()] = {
      operationId: operationId(route),
      tags: [route.tag],
      summary: route.summary,
      ...(route.description || route.access === 'session'
        ? {
            description: [route.description, route.access === 'session' ? 'Needs the admin page session; API tokens are refused.' : '']
              .filter(Boolean)
              .join(' '),
          }
        : {}),
      security: SECURITY[route.access],
      ...(options.adminGateway && route.path.startsWith('/api/admin/')
        ? { servers: [{ url: options.adminGateway.url }] }
        : {}),
      ...(params.length > 0 ? { parameters: params } : {}),
      ...(body ? { requestBody: body } : {}),
      responses: responses(route),
    };
  }
  return {
    openapi: '3.1.0',
    info: { title: 'VN Template Store API', version: options.version, description: DESCRIPTION },
    servers: [{ url: options.publicUrl }],
    tags: ['Templates', 'Uploads', 'Categories', 'Collections', 'Banners', 'Settings', 'Account', 'Public'].map((name) => ({ name })),
    paths,
    components: {
      schemas: Object.fromEntries(Object.entries(schemas).map(([id, schema]) => [id, clean(schema)])),
      securitySchemes: {
        bearerAuth: { type: 'http', scheme: 'bearer', description: 'An admin API token (vnts_...)' },
        sessionCookie: {
          type: 'apiKey',
          in: 'cookie',
          // Better Auth adds the __Secure- prefix when the store is served over HTTPS.
          name: options.adminGateway
            ? `__Secure-vn-${options.adminGateway.prefix.slice(1) || 'demo'}.session_token`
            : `${options.publicUrl.startsWith('https://') ? '__Secure-' : ''}better-auth.session_token`,
          description: 'The admin page session',
        },
      },
    },
  };
}
