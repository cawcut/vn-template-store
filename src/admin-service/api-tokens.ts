import type Database from 'better-sqlite3';

import {
  API_TOKEN_LIMITS,
  apiTokenNameTaken,
  countApiTokens,
  insertApiToken,
  listApiTokens,
  revokeApiToken,
  type ApiTokenRow,
} from '../api-tokens.js';
import type { Config } from '../config.js';
import { fail, field, ok, toId } from './result.js';

function view(row: ApiTokenRow) {
  return {
    id: row.id,
    name: row.name,
    token_prefix: row.token_prefix,
    created_at: row.created_at,
    last_used_at: row.last_used_at,
  };
}

// Admin API tokens. Only a signed-in admin manages them; a token cannot.
export function createApiTokenService(db: Database.Database, config: Config) {
  const adminUrl = config.adminGateway?.url ?? config.publicUrl;
  // Where a token is used.
  const usage = () => ({
    api_base_url: `${adminUrl}/api/admin`,
    mcp_url: `${adminUrl}/mcp`,
    openapi_url: `${config.publicUrl}/openapi.json`,
    ...(config.apiDocsUi ? { docs_ui_url: `${config.publicUrl}/api-docs` } : {}),
  });

  return {
    list: () => ({ items: listApiTokens(db).map(view), usage: usage() }),

    // Returns the token itself, the only time it can be read.
    create(body: unknown) {
      const raw = field(body, 'name');
      const name = typeof raw === 'string' ? raw.trim() : '';
      if (!name || [...name].length > API_TOKEN_LIMITS.NAME) {
        return fail(400, 'invalid_token_name', `name must be 1 to ${API_TOKEN_LIMITS.NAME} characters`);
      }
      if (apiTokenNameTaken(db, name)) return fail(400, 'duplicate_token_name', 'A token with this name exists');
      if (countApiTokens(db) >= API_TOKEN_LIMITS.COUNT) {
        return fail(400, 'too_many_tokens', `Revoke a token first; at most ${API_TOKEN_LIMITS.COUNT} tokens can exist`);
      }
      const { row, token } = insertApiToken(db, name);
      return ok({ ...view(row), token });
    },

    // Stops the token working at once.
    revoke(id: unknown) {
      const tokenId = toId(id);
      if (tokenId === undefined || !revokeApiToken(db, tokenId)) return fail(404, 'not_found', 'API token not found');
      return ok(undefined);
    },
  };
}
